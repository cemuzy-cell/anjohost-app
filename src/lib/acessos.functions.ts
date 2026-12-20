import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PAPEIS_ADMIN = ["master", "admin", "gestor", "supervisor", "rh", "finance", "operador", "operator", "atendente"] as const;
const PAPEIS_EQUIPE = ["equipe", "operador", "operator", "funcionario"] as const;

/** Convida (ou inclui, se ja tiver conta) uma pessoa na equipe de um cliente. */
export const convidarPessoa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        clienteId: z.string().uuid(),
        nome: z.string().trim().min(2, "Informe o nome").max(120),
        email: z.string().trim().toLowerCase().email("E-mail inválido").max(200),
        papel: z.enum(["admin", "membro"]),
        blocos: z.array(z.enum(["operacao", "comercial", "gestao", "financeiro"])).max(4),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const user = context.supabase as unknown as { rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };
    const { data: pode } = await user.rpc("sou_admin_do_cliente", { _cliente: data.clienteId });
    if (!pode) return { ok: false as const, error: "Só o administrador do cliente pode convidar pessoas." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = supabaseAdmin as any;
    const appUrl = (process.env["APP_URL"] || "https://anjohost-app.cemuzy.workers.dev").replace(/\/$/, "");

    let userId: string | null = null;
    let convidado = false;
    const { data: existente } = await admin.from("profiles").select("id").ilike("email", data.email).maybeSingle();
    if (existente?.id) {
      userId = existente.id as string;
    } else {
      const { data: inv, error } = await admin.auth.admin.inviteUserByEmail(data.email, {
        data: { full_name: data.nome },
        redirectTo: `${appUrl}/redefinir-senha`,
      });
      if (error || !inv?.user) {
        const msg = String(error?.message ?? "");
        if (/rate limit/i.test(msg)) return { ok: false as const, error: "Limite de e-mails de convite atingido. Tente de novo em alguns minutos." };
        return { ok: false as const, error: "Não foi possível enviar o convite: " + msg };
      }
      userId = inv.user.id as string;
      convidado = true;
    }

    const { error: mErr } = await admin.from("ah_membros").upsert(
      { cliente_id: data.clienteId, user_id: userId, papel: data.papel, blocos: data.blocos, ativo: true },
      { onConflict: "cliente_id,user_id" },
    );
    if (mErr) return { ok: false as const, error: mErr.message as string };

    if (convidado) await admin.from("profiles").upsert({ id: userId, email: data.email, full_name: data.nome, nome: data.nome, approved: true }, { onConflict: "id" });
    else await admin.from("profiles").update({ approved: true }).eq("id", userId);
    await admin.from("profiles").update({ cliente_atual_id: data.clienteId }).eq("id", userId).is("cliente_atual_id", null);

    const papeis = data.papel === "admin" ? PAPEIS_ADMIN : [...PAPEIS_EQUIPE, ...(data.blocos.includes("financeiro") ? ["finance"] : [])];
    await admin.from("user_roles").upsert(papeis.map((role) => ({ user_id: userId, role })), { onConflict: "user_id,role", ignoreDuplicates: true });

    return { ok: true as const, convidado };
  });
