import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/crm/integrations/supabase/auth-middleware";

/** Confirms the signed-in user's current password without touching their other sessions. */
async function senhaConfere(email: string, senha: string) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Configuração do servidor incompleta");
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email, password: senha }),
  });
  if (!res.ok) return false;
  const body = (await res.json().catch(() => null)) as { access_token?: string } | null;
  if (body?.access_token) {
    // Close only the temporary session created by this check.
    await fetch(`${url}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${body.access_token}` },
    }).catch(() => undefined);
  }
  return true;
}

export const alterarMeuEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ email: z.string().trim().toLowerCase().email().max(255), senhaAtual: z.string().min(1).max(72) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    const { data: atual, error: errAtual } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (errAtual || !atual.user?.email) throw new Error("Não foi possível carregar sua conta");
    if (atual.user.email.toLowerCase() === data.email) throw new Error("Esse já é o seu e-mail atual");
    if (!(await senhaConfere(atual.user.email, data.senhaAtual))) throw new Error("Senha atual incorreta");

    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { email: data.email, email_confirm: true });
    if (error) {
      const msg = /already|registered|exists/i.test(error.message) ? "Esse e-mail já está em uso por outro usuário" : error.message;
      throw new Error(msg);
    }
    await supabaseAdmin.from("profiles").update({ email: data.email }).eq("id", context.userId);
    return { email: data.email };
  });

export const alterarMinhaSenha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ senhaAtual: z.string().min(1).max(72), novaSenha: z.string().min(6).max(72) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.senhaAtual === data.novaSenha) throw new Error("A nova senha precisa ser diferente da atual");
    const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
    const { data: atual, error: errAtual } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (errAtual || !atual.user?.email) throw new Error("Não foi possível carregar sua conta");
    if (!(await senhaConfere(atual.user.email, data.senhaAtual))) throw new Error("Senha atual incorreta");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { password: data.novaSenha });
    if (error) throw new Error(error.code === "weak_password" ? "Senha fraca ou já vazada na internet. Escolha outra mais forte." : error.message);
    return { ok: true };
  });
