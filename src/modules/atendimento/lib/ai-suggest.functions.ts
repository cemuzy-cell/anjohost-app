import { createServerFn } from "@tanstack/react-start";
import type { HubLink } from "@/modules/atendimento/lib/owner-report-rules";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/atendimento/integrations/supabase/auth-middleware";
import { channelInfo, type Channel } from "@/modules/atendimento/lib/channels";
import { accessAllowed, trainingsFor, trainingsPrompt, type SourceStatus, type Training } from "@/modules/atendimento/lib/suggest-context";

export type SuggestionSource = SourceStatus | { key: "conversa" | "guesty" | "treino"; label: string; status: "ok"; detail: string };

export type SuggestResult =
  | { ok: true; suggestions: string[]; note: string; sources: SuggestionSource[] }
  | { ok: false; error: string };

const fmtDate = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");

export const suggestReplies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; draft?: string }) =>
    z
      .object({ conversationId: z.string().uuid(), draft: z.string().max(4000).optional() })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<SuggestResult> => {
    const { supabase, userId } = context;
    const { data: approved } = await supabase.rpc("is_approved", { _user_id: userId });
    if (!approved) return { ok: false, error: "Seu acesso ainda não foi aprovado pela Supervisão." };

    const { data: conv } = await supabase
      .from("conversations")
      .select("id, channel, contact_name, listing_name, reservation_code, check_in, check_out")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (!conv) return { ok: false, error: "Conversa não encontrada" };

    const { data: msgs } = await supabase
      .from("messages")
      .select("direction, body, sender_name, created_at, sent_via")
      .eq("conversation_id", conv.id)
      .order("created_at", { ascending: false })
      .limit(30);
    const history = [...(msgs ?? [])].reverse();
    if (history.length === 0) return { ok: false, error: "Ainda não há mensagens para basear a sugestão." };

    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    const myFirstName = (me?.full_name ?? "").trim().split(/\s+/)[0] ?? "";

    const transcript = history
      .map((m) => {
        const who =
          m.direction === "in"
            ? `CONTATO (${m.sender_name || conv.contact_name || "contato"})`
            : m.direction === "note"
              ? "NOTA INTERNA DA EQUIPE (não enviada ao contato)"
              : `ANJO HOST${m.sent_via === "automatico" ? " (mensagem automática)" : ""}`;
        return `[${m.created_at.slice(0, 16).replace("T", " ")}] ${who}: ${(m.body || "").slice(0, 1500)}`;
      })
      .join("\n");
    const recentText = history.slice(-10).map((m) => m.body).join(" ");

    const { gatherAppContext } = await import("@/modules/atendimento/lib/suhcasa-apps.server");
    const { data: hubLinks } = await supabase
      .from("conversation_hub_links")
      .select("kind, hub_id, label")
      .eq("conversation_id", conv.id);
    const [ctx, { data: trainingRows }] = await Promise.all([
      gatherAppContext({ ...conv, hub_links: (hubLinks ?? []) as HubLink[] }, recentText),
      supabase
        .from("ai_trainings")
        .select("id, situation, guidance, example_reply, audience, active")
        .eq("active", true)
        .order("created_at"),
    ]);
    const trainings = trainingsFor(conv.channel, (trainingRows ?? []) as Training[]);
    const trainingBlock = trainingsPrompt(trainings);

    const info = channelInfo(conv.channel as Channel);
    const ownerChat = conv.channel === "whatsapp_proprietario";
    const reservation = [
      conv.listing_name && `Apartamento (Guesty): ${conv.listing_name}`,
      conv.reservation_code && `Código da reserva: ${conv.reservation_code}`,
      conv.check_in && `Check-in: ${fmtDate(conv.check_in)}`,
      conv.check_out && `Check-out: ${fmtDate(conv.check_out)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const instructions = `Você ajuda a equipe de atendimento da Anjo Host, empresa de aluguel por temporada no Rio de Janeiro (Copacabana e região).
Escreva 3 opções de resposta para o atendente enviar AGORA ${ownerChat ? "ao proprietário do imóvel" : "ao hóspede"} pelo canal ${info.label}.
Regras:
- Responda no idioma da última mensagem do contato (português, inglês, espanhol etc.).
- Use apenas fatos da conversa e do CONTEXTO abaixo. Nunca invente preços, horários, endereços, senhas ou disponibilidade.
${
      accessAllowed(conv.channel, conv.check_in)
        ? `- Hoje é o dia do check-in: se o hóspede pedir ou for o momento de liberar a entrada, você pode usar a "Senha da fechadura" e o "Texto de acomodação liberada" do CONTEXTO. Nunca invente senha; se não estiverem no CONTEXTO, diga que a equipe vai enviar. No campo "observacao", lembre o atendente de conferir se o hóspede é o titular da reserva antes de enviar.`
        : `- Nunca envie senhas de porta/fechadura ou códigos de acesso; se pedirem, diga que serão enviados no dia do check-in pela equipe.`
    }
- Se faltar informação, escreva uma resposta cordial dizendo que vai verificar e explique no campo "observacao" o que o atendente precisa confirmar.
- Tom acolhedor, educado e objetivo, no estilo de mensagem de chat. Sem assinatura com placeholders como [Nome].${myFirstName ? ` Se for natural assinar, use "${myFirstName} - Anjo Host".` : ""}
- Opção 1: curta e direta. Opção 2: mais completa. Opção 3: uma alternativa de abordagem.
- "observacao" é só para o atendente (em português); deixe vazio se não houver nada a alertar.${
      trainingBlock
        ? `

TREINAMENTO DA EQUIPE SUHCASA — é assim que a equipe quer que você responda em cada situação.
Se a conversa se encaixar numa situação abaixo, siga o "COMO RESPONDER" e use o "EXEMPLO DE RESPOSTA" como modelo de tom e conteúdo (adapte ao idioma e aos fatos desta conversa).
O treinamento tem prioridade sobre o seu estilo padrão, mas nunca sobre as regras de segurança acima (senhas, fatos inventados).
Em "treinos_usados", liste os números (ex.: 1 para T1) dos treinamentos que você seguiu; deixe vazio se nenhum se aplicar.

${trainingBlock}`
        : `
- Deixe "treinos_usados" vazio.`
    }`;

    const contextBlock = [
      reservation && `RESERVA:\n${reservation}`,
      ctx.memo.facts && `ANJO HOST MEMO (cadastro do apartamento):\n${ctx.memo.facts}`,
      ctx.invest.facts && `INVESTOR HUB (cadastro do imóvel):\n${ctx.invest.facts}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const userContent = `CONTEXTO:\n${contextBlock || "(sem dados extras)"}\n\nCONVERSA (mais antiga primeiro):\n${transcript}${
      data.draft?.trim() ? `\n\nRASCUNHO DO ATENDENTE (melhore mantendo a intenção):\n${data.draft.trim()}` : ""
    }\n\nResponda em JSON.`;

    const { generateResponse, GatewayError, PaymentRequiredError, RateLimitError } = await import(
      "@lovable.dev/ai-gateway"
    );
    try {
      const r = await generateResponse({
        model: "openai/gpt-6-astra",
        instructions,
        input: [{ role: "user", content: userContent }],
        reasoning: { effort: "low" },
        text: {
          format: {
            type: "json_schema",
            name: "sugestoes_resposta",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["sugestoes", "observacao", "treinos_usados"],
              properties: {
                sugestoes: { type: "array", items: { type: "string" } },
                observacao: { type: "string" },
                treinos_usados: { type: "array", items: { type: "integer" } },
              },
            },
          },
        },
      });
      let raw = "";
      for (const item of r.output ?? []) {
        if (item.type === "message") {
          for (const c of item.content ?? []) if (c.type === "output_text") raw += c.text;
        }
      }
      const parsed = JSON.parse(raw || "{}") as { sugestoes?: unknown; observacao?: unknown; treinos_usados?: unknown };
      const used = (Array.isArray(parsed.treinos_usados) ? parsed.treinos_usados : [])
        .filter((n): n is number => typeof n === "number" && n >= 1 && n <= trainings.length)
        .map((n) => trainings[n - 1]!);
      const usedUnique = [...new Map(used.map((t) => [t.id, t])).values()];
      const suggestions = (Array.isArray(parsed.sugestoes) ? parsed.sugestoes : [])
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .slice(0, 3);
      if (suggestions.length === 0) return { ok: false, error: "A IA não conseguiu sugerir uma resposta. Tente de novo." };

      const sources: SuggestionSource[] = [
        { key: "conversa", label: "Conversa", status: "ok", detail: `${history.length} mensagens` },
        ...(reservation ? [{ key: "guesty" as const, label: "Reserva Guesty", status: "ok" as const, detail: conv.listing_name ?? "" }] : []),
        ...(usedUnique.length
          ? [
              {
                key: "treino" as const,
                label: "Treinamento",
                status: "ok" as const,
                detail: usedUnique.map((t) => t.situation.trim().slice(0, 40)).join(" · "),
              },
            ]
          : []),
        ctx.memo.status,
        ctx.invest.status,
      ];
      return { ok: true, suggestions, note: typeof parsed.observacao === "string" ? parsed.observacao : "", sources };
    } catch (e) {
      console.error("suggestReplies:", e);
      if (e instanceof PaymentRequiredError)
        return { ok: false, error: "Os créditos de IA acabaram. Adicione créditos no workspace para continuar." };
      if (e instanceof RateLimitError)
        return { ok: false, error: "Muitas sugestões em pouco tempo. Aguarde alguns segundos e tente de novo." };
      if (e instanceof GatewayError) return { ok: false, error: "A IA não respondeu agora. Tente de novo em instantes." };
      return { ok: false, error: "Não foi possível gerar a sugestão." };
    }
  });
