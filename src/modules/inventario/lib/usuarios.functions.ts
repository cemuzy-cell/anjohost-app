import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/inventario/integrations/supabase/auth-middleware";

async function exigirMaster(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Apenas o master pode gerenciar usuários");
  const { supabaseAdmin } = await import("@/modules/inventario/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const listarUsuarios = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = await exigirMaster(context);
    const { data, error } = await (await import("@/lib/tenant-context.server")).listarUsuariosDoCliente(admin, { perPage: 200 });
    if (error) throw new Error(error.message);
    const { data: roles } = await admin.from("user_roles").select("user_id,role");
    return data.users.map((u) => ({
      id: u.id,
      email: u.email ?? "",
      nome: (u.user_metadata?.['nome'] as string) ?? "",
      criado: u.created_at,
      ultimo: u.last_sign_in_at ?? null,
      master: !!roles?.some((r) => r.user_id === u.id && r.role === "admin"),
    }));
  });

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().email(), senha: z.string().min(8), nome: z.string().max(100), master: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const admin = await exigirMaster(context);
    const { data: r, error } = await admin.auth.admin.createUser({
      email: data.email, password: data.senha, email_confirm: true, user_metadata: { nome: data.nome },
    });
    if (error) throw new Error(error.message);
    await admin.from("user_roles").insert({ user_id: r.user.id, role: data.master ? "admin" : "user" });
    return { ok: true };
  });

export const alterarSenha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), senha: z.string().min(8) }).parse(d))
  .handler(async ({ data, context }) => {
    const admin = await exigirMaster(context);
    const { error } = await admin.auth.admin.updateUserById(data.id, { password: data.senha });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Cada usuário troca o próprio e-mail; exige a senha atual para confirmar.
export const alterarMeuEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ email: z.string().trim().toLowerCase().email().max(255), senhaAtual: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/modules/inventario/integrations/supabase/client.server");
    const { data: atual, error: e1 } = await admin.auth.admin.getUserById(context.userId);
    if (e1 || !atual.user?.email) throw new Error("Usuário não encontrado");
    if (atual.user.email.toLowerCase() === data.email) throw new Error("Esse já é o seu e-mail atual");

    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const check = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
    const { error: e2 } = await check.auth.signInWithPassword({ email: atual.user.email, password: data.senhaAtual });
    if (e2) throw new Error("Senha atual incorreta");

    const { error } = await admin.auth.admin.updateUserById(context.userId, { email: data.email, email_confirm: true });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) throw new Error("Esse e-mail já está em uso por outro usuário");
      throw new Error("Não foi possível trocar o e-mail");
    }
    return { ok: true };
  });

export const removerUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.id === context.userId) throw new Error("Você não pode remover a si mesmo");
    const admin = await exigirMaster(context);
    await admin.from("user_roles").delete().eq("user_id", data.id);
    const { error } = await admin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
