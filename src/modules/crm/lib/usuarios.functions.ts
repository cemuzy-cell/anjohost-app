import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/crm/integrations/supabase/auth-middleware";

async function getRoles(userId: string) {
  const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  return (data ?? []).map((r) => r.role as string);
}
async function assertAdmin(_supabase: any, userId: string) {
  const roles = await getRoles(userId);
  if (!roles.includes("admin") && !roles.includes("supervisor")) throw new Error("Apenas master ou supervisão podem gerenciar usuários");
  return roles.includes("admin");
}

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    const { data, error } = await (await import("@/lib/tenant-context.server")).listarUsuariosDoCliente(supabaseAdmin, { perPage: 200 });
    if (error) throw new Error(error.message);
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role");
    return data.users.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      nome: (u.user_metadata?.["nome"] as string) ?? "",
      roles: (roles ?? []).filter((r) => r.user_id === u.id).map((r) => r.role as string),
    }));
  });

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ nome: z.string().trim().min(1).max(100), email: z.string().email(), senha: z.string().min(6).max(72) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.senha,
      email_confirm: true,
      user_metadata: { nome: data.nome },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Erro ao criar usuário");
    await vincular(context, created.user.id, false);
    await supabaseAdmin.from("profiles").upsert({ id: created.user.id, email: data.email, nome: data.nome });
    await supabaseAdmin.from("user_roles").insert({ user_id: created.user.id, role: "equipe" });
    return { ok: true };
  });

export const alterarAcesso = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), ativo: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    if (data.userId === context.userId) throw new Error("Você não pode alterar seu próprio acesso");
    const alvo = await getRoles(data.userId);
    if (alvo.includes("admin") || alvo.includes("supervisor")) throw new Error("Apenas o master altera a supervisão");
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    if (data.ativo) {
      await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: "equipe" }, { onConflict: "user_id,role" });
    } else {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "equipe");
    }
    return { ok: true };
  });

export const alterarSupervisao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), supervisor: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const master = await assertAdmin(context.supabase, context.userId);
    if (!master) throw new Error("Apenas o master define a supervisão");
    if (data.userId === context.userId) throw new Error("Você não pode alterar seu próprio acesso");
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    if (data.supervisor) {
      await supabaseAdmin.from("user_roles").upsert({ user_id: data.userId, role: "supervisor" }, { onConflict: "user_id,role" });
    } else {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "supervisor");
    }
    return { ok: true };
  });

export const meuPapel = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({ roles: await getRoles(context.userId) }));

/** Inclui a pessoa recem-criada na equipe do cliente atual (tabela ah_membros). */
async function vincular(context: { supabase: unknown }, userId: string, admin: boolean) {
  const { error } = await (context.supabase as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> })
    .rpc("vincular_membro", { _user: userId, _papel: admin ? "admin" : "membro" });
  if (error) throw new Error("Conta criada, mas não foi possível incluir na equipe: " + error.message);
}
