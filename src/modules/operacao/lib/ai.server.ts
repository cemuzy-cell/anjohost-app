import { GatewayError, generateResponse } from "@lovable.dev/ai-gateway";
import type { AiField, AiMode } from "@/modules/operacao/lib/ai-suggest";

const FIELD_GUIDE: Record<AiField, string> = {
  title: "o TÍTULO curto de uma demanda (no máximo 80 caracteres, sem ponto final)",
  description: "a DESCRIÇÃO de uma demanda: o problema, onde, contato e o que já foi feito",
  result: "o RESULTADO FINAL de uma demanda finalizada: o que foi feito e como ficou",
  pending: "o MOTIVO DE PENDÊNCIA de uma demanda: o que falta para concluir e quem/quando",
  note: "uma ATUALIZAÇÃO/OBSERVAÇÃO no histórico de uma demanda",
  handover: "o RESUMO DO REPASSE DE TURNO para o próximo turno: ocorrências, recados e o que acompanhar",
  handover_note: "uma OBSERVAÇÃO curta ao confirmar o recebimento de um repasse de turno",
};

const BASE = `Você ajuda a equipe de operação da Anjo Host (aluguel de temporada no Rio de Janeiro) a preencher o sistema interno "Operação Dia e Noite".
Escreva sempre em português do Brasil, tom profissional, direto e objetivo, como um operador experiente.
Use apenas as informações do contexto e do texto digitado. Nunca invente nomes, horários, valores, telefones ou fatos que não foram informados.
Responda somente com o texto pedido, sem aspas, sem markdown e sem comentários.`;

export type SuggestResult = { ok: true; text: string } | { ok: false; error: string };

export async function suggestText(input: {
  mode: AiMode;
  field: AiField;
  text: string;
  context: string;
}): Promise<SuggestResult> {
  const guide = FIELD_GUIDE[input.field];
  const instructions =
    input.mode === "complete"
      ? `${BASE}
Tarefa: o usuário está digitando ${guide}. Sugira APENAS a continuação natural do texto, a partir do ponto exato onde ele parou (poucas palavras até no máximo uma frase curta).
Não repita o que já foi digitado. Se o texto já parece completo ou não houver continuação útil, responda vazio.`
      : `${BASE}
Tarefa: escreva ${guide}.
Se já houver texto digitado, reescreva-o mais claro e completo, mantendo todos os fatos. Se estiver vazio, escreva um rascunho a partir do contexto.
${input.field === "title" ? "Responda com uma única linha." : "Seja conciso (até 6 linhas)."}`;

  const userMsg = [
    input.context ? `Contexto:\n${input.context}` : "Contexto: (nenhum)",
    input.mode === "complete"
      ? `Texto digitado até agora:\n${input.text}`
      : `Texto atual do campo:\n${input.text || "(vazio)"}`,
  ].join("\n\n");

  try {
    const res = await generateResponse({
      model: "openai/gpt-6-astra",
      instructions,
      input: userMsg,
      reasoning: { effort: "low" },
      max_output_tokens: input.mode === "complete" ? 800 : 2000,
    });
    let out = "";
    for (const item of res.output) {
      if (item.type !== "message") continue;
      for (const c of item.content) if (c.type === "output_text") out += c.text;
    }
    out = out.replace(/^["“]|["”]$/g, "").trimEnd();
    if (input.mode === "write") out = out.trim();
    if (input.field === "title") out = out.split("\n")[0]!.slice(0, 200);
    return { ok: true, text: out.slice(0, 4000) };
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("AI suggest failed", e.code, e.httpStatus, e.ids);
      if (e.code === "rate_limited") return { ok: false, error: "Muitos pedidos à IA agora. Tente em instantes." };
      if (e.code === "payment_required") return { ok: false, error: "Créditos de IA esgotados no workspace." };
      return { ok: false, error: "A IA não respondeu. Tente de novo." };
    }
    console.error("AI suggest error", e);
    return { ok: false, error: "A IA não respondeu. Tente de novo." };
  }
}
