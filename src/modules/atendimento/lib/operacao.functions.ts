import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import { requireWriteAccess } from "@/modules/atendimento/lib/write-access";
import {
  DEMAND_CATEGORIES,
  DEMAND_PRIORITIES,
  OPERACAO_URL,
  checkinPayload,
  checkinViaApi,
  demandPayload,
  docsPayload,
} from "@/modules/atendimento/lib/operacao-links";

export type OperacaoResult = { ok: true; message: string; url: string } | { ok: false; error: string };

const s = (max: number) => z.string().max(max);

const demandInput = z.object({
  conversationId: z.string().uuid(),
  requestId: z.string().uuid(),
  form: z.object({
    titulo: z.string().trim().min(3).max(200),
    categoria: z.enum(DEMAND_CATEGORIES.map((c) => c.id) as [string, ...string[]]),
    prioridade: z.enum(DEMAND_PRIORITIES.map((c) => c.id) as [string, ...string[]]),
    descricao: s(4000),
    imovel: s(200),
    hospede_nome: s(200),
    hospede_telefone: s(40),
    codigo_reserva: s(120),
  }),
});

const checkinInput = z.object({
  conversationId: z.string().uuid(),
  form: z.object({
    hospede_nome: z.string().trim().min(1).max(200),
    imovel: s(200),
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    horario: s(5),
    checkout: s(10),
    hospedes: s(3),
    hospede_telefone: s(40),
    observacoes: s(2000),
    status: z.enum(["previsto", "realizado"]),
  }),
});

async function guard(
  supabase: SupabaseClient<Database>,
  userId: string,
  conversationId: string,
) {
  const { data: approved } = await supabase.rpc("is_approved", { _user_id: userId });
  if (!approved) return { error: "Seu acesso ainda não foi aprovado pela Supervisão." } as const;
  const { data: conv } = await supabase.from("conversations").select("id, channel, reservation_code, contact_name, check_in").eq("id", conversationId).maybeSingle();
  if (!conv) return { error: "Conversa não encontrada" } as const;
  return { conv } as const;
}

export const createOperacaoDemand = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: unknown) => demandInput.parse(input))
  .handler(async ({ data, context }): Promise<OperacaoResult> => {
    const g = await guard(context.supabase, context.userId, data.conversationId);
    if ("error" in g) return { ok: false, error: g.error };
    const email = typeof context.claims?.email === "string" ? context.claims.email : null;
    const { postOperacao } = await import("@/modules/atendimento/lib/operacao.server");
    const r = await postOperacao("demandas", demandPayload(data.form as Parameters<typeof demandPayload>[0], email, data.requestId));
    if (!r.ok) return { ok: false, error: r.erro ?? "Não foi possível gerar a demanda" };
    return {
      ok: true,
      message: r.situacao === "ja_existia" ? `Demanda #${r.codigo} já tinha sido gerada` : `Demanda #${r.codigo} gerada`,
      url: r.id ? `${OPERACAO_URL}/demandas/${r.id}` : `${OPERACAO_URL}/demandas`,
    };
  });

export const registerOperacaoCheckin = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: unknown) => checkinInput.parse(input))
  .handler(async ({ data, context }): Promise<OperacaoResult> => {
    const g = await guard(context.supabase, context.userId, data.conversationId);
    if ("error" in g) return { ok: false, error: g.error };
    if (!checkinViaApi(g.conv.channel))
      return { ok: false, error: "Reservas do PMS já aparecem sozinhas no Operação Dia e Noite." };
    const { postOperacao } = await import("@/modules/atendimento/lib/operacao.server");
    const r = await postOperacao("checkins", checkinPayload(data.form, data.conversationId));
    if (!r.ok) return { ok: false, error: r.erro ?? "Não foi possível registrar o check-in" };
    return {
      ok: true,
      message: r.situacao === "atualizado" ? "Check-in atualizado no Operação" : "Check-in registrado no Operação",
      url: `${OPERACAO_URL}/checkins`,
    };
  });

export const markOperacaoDocsReceived = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: unknown) => z.object({ conversationId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<OperacaoResult> => {
    const g = await guard(context.supabase, context.userId, data.conversationId);
    if ("error" in g) return { ok: false, error: g.error };
    const email = typeof context.claims?.email === "string" ? context.claims.email : null;
    const body = docsPayload(g.conv, email);
    if (!body)
      return {
        ok: false,
        error:
          g.conv.channel === "whatsapp_proprietario"
            ? "Conversa de proprietário não tem check-in."
            : "Esta conversa ainda não tem reserva (sem código nem data de check-in).",
      };
    const { postOperacaoDocs } = await import("@/modules/atendimento/lib/operacao.server");
    const r = await postOperacaoDocs(body);
    if (!r.ok) return { ok: false, error: r.erro };
    return {
      ok: true,
      message: `Documentos recebidos registrados${r.hospede ? ` · ${r.hospede}` : ""}`,
      url: `${OPERACAO_URL}/checkins`,
    };
  });
