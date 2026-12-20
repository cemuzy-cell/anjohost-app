import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireWriteAccess } from "@/modules/atendimento/lib/write-access";
import { CRM_LEAD_TIPOS, CRM_URL, canSendToCrm, crmLeadPayload, crmLeadProblem, type CrmLeadForm } from "@/modules/atendimento/lib/crm-links";

export type CrmResult = { ok: true; message: string; url: string } | { ok: false; error: string };

const s = (max: number) => z.string().max(max);

const input = z.object({
  conversationId: z.string().uuid(),
  form: z.object({
    tipo: z.enum(CRM_LEAD_TIPOS.map((t) => t.id) as [string, ...string[]]),
    proprietario: s(120),
    celular: s(30),
    email: s(255),
    bairro: s(80),
    endereco_completo: s(1000),
    observacoes: s(2000),
  }),
});

export const createCrmLead = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data, context }): Promise<CrmResult> => {
    const { supabase, userId } = context;
    const { data: approved } = await supabase.rpc("is_approved", { _user_id: userId });
    if (!approved) return { ok: false, error: "Seu acesso ainda não foi aprovado pela Supervisão." };
    const { data: conv } = await supabase
      .from("conversations")
      .select("id, channel, is_group, contact_name, contact_phone")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (!conv) return { ok: false, error: "Conversa não encontrada" };
    if (!canSendToCrm(conv)) return { ok: false, error: "Só contatos do WhatsApp Proprietário viram lead no CRM." };
    const form = data.form as CrmLeadForm;
    const problem = crmLeadProblem(form);
    if (problem) return { ok: false, error: problem };
    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    const { postCrmLead } = await import("@/modules/atendimento/lib/crm.server");
    const r = await postCrmLead(crmLeadPayload(form, me?.full_name ?? null));
    if (!r.ok) return { ok: false, error: r.erro };
    return {
      ok: true,
      message: r.situacao === "ja_existia" ? "Este contato já era lead no CRM" : "Lead criado no Anjo Host CRM",
      url: `${CRM_URL}/leads`,
    };
  });
