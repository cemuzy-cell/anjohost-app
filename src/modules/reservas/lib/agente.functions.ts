import { createServerFn } from "@tanstack/react-start";
import { idiomaDoCliente, paraIdioma } from "./ia-idioma";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AGENTE_PADRAO, instrucoesAvaliacao, instrucoesDoAgente, interpretar, montarContexto, pedidoDoUsuario, type AgenteCfg, type Conhecimento, type ImovelAgente, type Resultado } from "./agente";
import type { Reserva } from "./hospedagem";

// Funcoes do agente de IA (exigem login; leem os dados com as permissoes do usuario, entao respeitam o cliente atual).

type Q = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown }>;
};

export const SEM_IA = "Os agentes de IA fazem parte dos planos Essencial e Operação. Fale com a Anjo Host para liberar.";

/** O cliente atual tem o bloco de IA (planos Essencial e Operação)? */
async function temIa(db: Q): Promise<boolean> {
  const { data } = await db.rpc("tem_bloco", { _bloco: "ia" });
  return data === true;
}

function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function configuracao(db: Q): Promise<{ cfg: AgenteCfg; empresa: string }> {
  const [{ data: a }, { data: acesso }] = await Promise.all([db.from("ia_agente").select("*").maybeSingle(), db.rpc("meu_acesso")]);
  const empresa = ((acesso as { cliente_nome?: string } | null)?.cliente_nome || "Anjo Host").trim();
  return { cfg: { ...AGENTE_PADRAO, ...((a as Partial<AgenteCfg> | null) ?? {}) }, empresa };
}

function erro(e: unknown): { ok: false; error: string; semChave?: boolean } {
  const msg = e instanceof Error ? e.message : String(e);
  return { ok: false, error: msg, semChave: e?.constructor?.name === "IaIndisponivel" || /chave|créditos/i.test(msg) };
}

export const statusIa = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { provedorIa } = await import("./ia.server");
    return { provedor: provedorIa() };
  });

export const sugerirResposta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { bookingId?: string | null; listingId?: string | null; mensagem: string; rascunho?: string }) => {
    const mensagem = String(d.mensagem ?? "").slice(0, 8000);
    if (!mensagem.trim()) throw new Error("Cole a mensagem do hóspede.");
    return { bookingId: d.bookingId || null, listingId: d.listingId || null, mensagem, rascunho: String(d.rascunho ?? "").slice(0, 3000) };
  })
  .handler(async ({ data, context }): Promise<({ ok: true; id: string | null } & Resultado) | { ok: false; error: string; semChave?: boolean }> => {
    try {
      const db = context.supabase as unknown as Q;
      if (!(await temIa(db))) return { ok: false, error: SEM_IA };
      const hoje = hojeSP();
      const { cfg, empresa } = await configuracao(db);

      let reserva: Reserva | null = null;
      if (data.bookingId) {
        const { data: b } = await db.from("ch_bookings").select("id,listing_id,guest_name,phone,email,guests,channel,check_in,check_out,total,valor_pago,status,ota_code,hora_entrada,hora_saida,guia_token,created_at").eq("id", data.bookingId).maybeSingle();
        if (b) reserva = { ...(b as Reserva), total: (b as Reserva).total == null ? null : Number((b as Reserva).total), valor_pago: Number((b as Reserva).valor_pago ?? 0) };
      }
      const listingId = reserva?.listing_id ?? data.listingId;
      let imovel: (ImovelAgente & { politica_id: string | null }) | null = null;
      if (listingId) {
        const { data: l } = await db.from("ch_listings").select("id,name,hora_entrada_padrao,hora_saida_padrao,guia,politica_id").eq("id", listingId).maybeSingle();
        if (l) imovel = { ...(l as ImovelAgente & { politica_id: string | null }), guia: (l as ImovelAgente).guia ?? {} };
      }
      const [pol, ext, kb] = await Promise.all([
        imovel?.politica_id
          ? db.from("politicas_cancelamento").select("nome,regras").eq("id", imovel.politica_id).maybeSingle()
          : db.from("politicas_cancelamento").select("nome,regras").eq("padrao", true).limit(1).maybeSingle(),
        db.from("hosp_extras").select("nome,preco,descricao,imoveis").eq("ativo", true),
        db.from("ia_conhecimento").select("id,listing_id,pergunta,resposta,ativo").eq("ativo", true).limit(200),
      ]);
      const extras = ((ext.data ?? []) as { nome: string; preco: number; descricao: string | null; imoveis: string[] }[]).filter(
        (e) => !e.imoveis?.length || (imovel && e.imoveis.includes(imovel.id)),
      );
      const base = process.env["APP_URL"] || "";
      const contexto = montarContexto(
        {
          hoje,
          reserva,
          imovel,
          politica: (pol.data as { nome: string; regras: { dias_antes: number; reembolso_pct: number }[] } | null) ?? null,
          extras,
          conhecimento: (kb.data ?? []) as Conhecimento[],
          linkGuia: reserva && base ? `${base}/h/${reserva.guia_token}` : null,
        },
        cfg,
      );

      const { chamarIa } = await import("./ia.server");
      const bruto = await chamarIa(paraIdioma(instrucoesDoAgente(cfg, empresa), await idiomaDoCliente(db)), pedidoDoUsuario(contexto, data.mensagem, data.rascunho));
      const r = interpretar(bruto);
      if (!r) return { ok: false, error: "A IA não conseguiu montar a resposta. Tente de novo." };

      const { data: salvo } = await db
        .from("ia_respostas")
        .insert({
          booking_id: reserva?.id ?? null,
          listing_id: imovel?.id ?? null,
          mensagem: data.mensagem.slice(0, 4000),
          sugestoes: r.sugestoes,
          observacao: r.observacao || null,
          urgencia: r.urgencia,
          sentimento: r.sentimento,
          assunto: r.assunto || null,
        })
        .select("id")
        .maybeSingle();
      return { ok: true, id: (salvo as { id: string } | null)?.id ?? null, ...r };
    } catch (e) {
      console.error("sugerirResposta:", e);
      return erro(e);
    }
  });

export const sugerirRespostaAvaliacao = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { avaliacaoId: string }) => ({ avaliacaoId: String(d.avaliacaoId) }))
  .handler(async ({ data, context }): Promise<{ ok: true; texto: string } | { ok: false; error: string; semChave?: boolean }> => {
    try {
      const db = context.supabase as unknown as Q;
      if (!(await temIa(db))) return { ok: false, error: SEM_IA };
      const { data: a } = await db.from("avaliacoes").select("hospede,nota,escala,comentario,canal,listing_id").eq("id", data.avaliacaoId).maybeSingle();
      if (!a) return { ok: false, error: "Avaliação não encontrada." };
      const av = a as { hospede: string | null; nota: number; escala: number; comentario: string | null; canal: string; listing_id: string | null };
      let nomeImovel = "";
      if (av.listing_id) {
        const { data: l } = await db.from("ch_listings").select("name").eq("id", av.listing_id).maybeSingle();
        nomeImovel = (l as { name: string } | null)?.name ?? "";
      }
      const { cfg, empresa } = await configuracao(db);
      const { chamarIa } = await import("./ia.server");
      const texto = (
        await chamarIa(
          paraIdioma(instrucoesAvaliacao(cfg, empresa), await idiomaDoCliente(db)),
          `Canal: ${av.canal}\nImóvel: ${nomeImovel || "—"}\nHóspede: ${av.hospede || "—"}\nNota: ${av.nota}/${av.escala}\nComentário: ${av.comentario?.trim() || "(sem comentário)"}`,
          500,
        )
      )
        .trim()
        .replace(/^"|"$/g, "");
      if (!texto) return { ok: false, error: "A IA não devolveu texto. Tente de novo." };
      return { ok: true, texto };
    } catch (e) {
      console.error("sugerirRespostaAvaliacao:", e);
      return erro(e);
    }
  });
