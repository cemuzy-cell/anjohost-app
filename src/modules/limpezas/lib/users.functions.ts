import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";
import { canCreateRole, profileRoles } from "./company-team";
import { canManageAccounts } from "./user-permissions";

export const listAccountEmails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (error || !canManageAccounts((roles ?? []).map(r => r.role))) throw new Error("Apenas o Master pode editar as contas.");
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const result: { id: string; email: string }[] = [];
    for (let page = 1; ; page++) {
      const { data, error } = await (await import("@/lib/tenant-context.server")).listarUsuariosDoCliente(supabaseAdmin, { page, perPage: 100 });
      if (error) throw new Error(error.message);
      result.push(...data.users.map(u => ({ id: u.id, email: u.email ?? "" })));
      if (data.users.length < 100) break;
    }
    return result;
  });

export const updateUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), name: z.string().trim().min(1).max(120), email: z.string().trim().email().max(255), password: z.string().min(6).max(72).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (error || !canManageAccounts((roles ?? []).map(r => r.role))) throw new Error("Apenas o Master pode editar as contas.");
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { data: existing, error: readError } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (readError || !existing.user) throw new Error("Usuário não encontrado.");
    const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ...(existing.user.email !== data.email ? { email: data.email, email_confirm: true } : {}),
      ...(data.password ? { password: data.password } : {}),
      user_metadata: { ...existing.user.user_metadata, full_name: data.name },
    });
    if (authError) throw new Error(authError.message);
    const { error: profileError } = await supabaseAdmin.from("profiles").update({ full_name: data.name }).eq("id", data.userId);
    if (profileError) throw new Error(profileError.message);
    return { ok: true };
  });

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().email().max(255),
      password: z.string().min(6).max(72),
      role: z.enum(["master", "supervisor", "cleaner", "client", "maintenance", "operator", "cleaning_supervisor"]),
      companyId: z.string().uuid().nullable(),
      companyIds: z.array(z.string().uuid()).max(100).default([]),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const r = (roles ?? []).map((x) => x.role);
    if (!canCreateRole(r, data.role)) throw new Error("Você não pode criar este tipo de usuário.");
    let companyIds = [...new Set(data.companyIds)];
    if (!r.includes("master") && !r.includes("supervisor")) {
      const { data: own } = await context.supabase.from("profiles").select("company_id").eq("id", context.userId).single();
      if (!own?.company_id) throw new Error("Sua conta não está vinculada a uma empresa.");
      companyIds = [own.company_id];
    }
    if (["operator", "cleaning_supervisor"].includes(data.role) && !companyIds.length) throw new Error("Selecione ao menos uma empresa vinculada.");
    if (companyIds.length) {
      const { data: companies, error } = await context.supabase.from("companies").select("id").in("id", companyIds);
      if (error || companies?.length !== companyIds.length) throw new Error("Empresa inválida ou sem permissão.");
    }
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.name },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Erro ao criar usuário");
    const id = created.user.id;
    await vincular(context, id, data.role === "master");
    await supabaseAdmin.from("profiles").update({
      full_name: data.name,
      company_id: data.role === "client" ? data.companyId : null,
    }).eq("id", id);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", id);
    const { error: rErr } = await supabaseAdmin.from("user_roles").insert(
      profileRoles(data.role).map((role) => ({ user_id: id, role })),
    );
    if (rErr) throw new Error(rErr.message);
    if (profileRoles(data.role).includes("cleaner")) {
      const { error } = await supabaseAdmin.from("cleaner_course_exemptions").insert({ user_id: id, created_by: context.userId });
      if (error) throw new Error(error.message);
    }
    if (["cleaner", "operator", "cleaning_supervisor"].includes(data.role) && companyIds.length) {
      const { error } = await supabaseAdmin.from("company_team").insert(companyIds.map(company_id => ({ user_id: id, company_id })));
      if (error) throw new Error(error.message);
    }
    return { id };
  });

export const resetUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), password: z.string().min(6).max(72) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (!(roles ?? []).some((x) => x.role === "master")) throw new Error("Apenas o Master pode trocar a senha de outros usuários.");
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Signed-in user changes their own login e-mail after confirming their current password. */
export const changeMyEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ email: z.string().trim().toLowerCase().email().max(255), password: z.string().min(1).max(72) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createClient } = await import("@supabase/supabase-js");
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { data: current, error: uErr } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (uErr || !current.user?.email) throw new Error("Não foi possível ler sua conta.");
    if (current.user.email.toLowerCase() === data.email) throw new Error("Este já é o seu e-mail.");

    const key = process.env['SUPABASE_PUBLISHABLE_KEY']!;
    const check = createClient(process.env['SUPABASE_URL']!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(input, { ...init, headers: h });
        },
      },
    });
    const { error: pwErr } = await check.auth.signInWithPassword({ email: current.user.email, password: data.password });
    if (pwErr) throw new Error("Senha atual incorreta.");
    await check.auth.signOut().catch(() => {});

    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { email: data.email, email_confirm: true });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) throw new Error("Este e-mail já está em uso por outra conta.");
      throw new Error(error.message);
    }
    return { ok: true };
  });

/** Inclui a pessoa recem-criada na equipe do cliente atual (tabela ah_membros). */
async function vincular(context: { supabase: unknown }, userId: string, admin: boolean) {
  const { error } = await (context.supabase as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> })
    .rpc("vincular_membro", { _user: userId, _papel: admin ? "admin" : "membro" });
  if (error) throw new Error("Conta criada, mas não foi possível incluir na equipe: " + error.message);
}
