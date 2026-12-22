// Agente de respostas: monta o contexto e as instrucoes e interpreta a saida da IA (puro, testavel).
import { diffDays } from "./dates";
import type { Guia, Reserva } from "./hospedagem";

export type AgenteCfg = {
  nome: string;
  tom: "acolhedor" | "formal" | "descontraido" | "objetivo";
  assinatura: string | null;
  instrucoes: string | null;
  liberar_acesso_no_dia: boolean;
};

export const AGENTE_PADRAO: AgenteCfg = { nome: "Anjo", tom: "acolhedor", assinatura: null, instrucoes: null, liberar_acesso_no_dia: true };

export const TONS: Record<AgenteCfg["tom"], string> = {
  acolhedor: "Acolhedor",
  formal: "Formal",
  descontraido: "Descontraído",
  objetivo: "Objetivo",
};

const TOM_TEXTO: Record<AgenteCfg["tom"], string> = {
  acolhedor: "acolhedor, gentil e prestativo, como um bom anfitrião",
  formal: "formal e cordial, sem gírias",
  descontraido: "leve e simpático, próximo, sem exagerar",
  objetivo: "direto e cordial, frases curtas",
};

export type Conhecimento = { id: string; listing_id: string | null; pergunta: string; resposta: string; ativo: boolean };

export type ImovelAgente = {
  id: string;
  name: string;
  hora_entrada_padrao: string;
  hora_saida_padrao: string;
  guia: Guia;
};

export type Contexto = {
  hoje: string;
  reserva: Reserva | null;
  imovel: ImovelAgente | null;
  politica: { nome: string; regras: { dias_antes: number; reembolso_pct: number }[] } | null;
  extras: { nome: string; preco: number; descricao: string | null }[];
  conhecimento: Conhecimento[];
  linkGuia: string | null;
};

export type Resultado = {
  sugestoes: string[];
  observacao: string;
  urgencia: "nenhuma" | "baixa" | "alta";
  sentimento: "positivo" | "neutro" | "negativo";
  assunto: string;
  tarefa: { titulo: string; tipo: "manutencao" | "limpeza" | "vistoria" | "outro" } | null;
};

const br = (k: string) => k.split("-").reverse().join("/");

/** Momento da estadia em relacao a hoje. */
export function fase(r: Reserva, hoje: string): "antes" | "chegada" | "hospedado" | "saida" | "depois" | "cancelada" {
  if (r.status === "cancelada") return "cancelada";
  if (hoje < r.check_in) return "antes";
  if (hoje === r.check_in) return "chegada";
  if (hoje < r.check_out) return "hospedado";
  if (hoje === r.check_out) return "saida";
  return "depois";
}

/** Instrucoes de acesso so podem ir ao hospede do dia da entrada ate a saida, e so se a gestora permitir. */
export function podeLiberarAcesso(r: Reserva | null, hoje: string, cfg: AgenteCfg): boolean {
  if (!r || !cfg.liberar_acesso_no_dia) return false;
  const f = fase(r, hoje);
  return f === "chegada" || f === "hospedado" || f === "saida";
}

const FASE_TEXTO = {
  antes: "ainda não chegou",
  chegada: "chega hoje",
  hospedado: "está hospedado agora",
  saida: "sai hoje",
  depois: "já saiu",
  cancelada: "reserva cancelada",
} as const;

export function montarContexto(c: Contexto, cfg: AgenteCfg): string {
  const partes: string[] = [`HOJE: ${br(c.hoje)}`];
  const r = c.reserva;
  const im = c.imovel;
  if (r) {
    const noites = diffDays(r.check_in, r.check_out);
    partes.push(
      [
        "RESERVA:",
        `- Hóspede: ${r.guest_name}${r.guests ? ` (${r.guests} pessoa(s))` : ""}`,
        `- Canal: ${r.channel}`,
        `- Entrada: ${br(r.check_in)} a partir das ${r.hora_entrada || im?.hora_entrada_padrao || "15:00"}`,
        `- Saída: ${br(r.check_out)} até as ${r.hora_saida || im?.hora_saida_padrao || "11:00"}`,
        `- Noites: ${noites}`,
        `- Situação: ${FASE_TEXTO[fase(r, c.hoje)]}`,
        r.total != null ? `- Valor total: R$ ${r.total.toFixed(2)} (pago: R$ ${r.valor_pago.toFixed(2)})` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  if (im) {
    const g = im.guia ?? {};
    const linhas = [
      `IMÓVEL: ${im.name}`,
      !r && `- Entrada padrão a partir das ${im.hora_entrada_padrao}; saída até as ${im.hora_saida_padrao}`,
      g.endereco && `- Endereço: ${g.endereco}`,
      g.como_chegar && `- Como chegar: ${g.como_chegar}`,
      g.wifi_rede && `- Wi-Fi: rede "${g.wifi_rede}"${g.wifi_senha ? `, senha "${g.wifi_senha}"` : ""}`,
      g.regras && `- Regras da casa: ${g.regras}`,
      g.checkout && `- Instruções de saída: ${g.checkout}`,
      g.contato && `- Contato da equipe: ${g.contato}`,
      dicasDoBairro(g.recomendacoes) && `- Dicas do bairro: ${dicasDoBairro(g.recomendacoes)}`,
      podeLiberarAcesso(r, c.hoje, cfg) && g.acesso ? `- INSTRUÇÕES DE ACESSO (pode enviar hoje): ${g.acesso}` : g.acesso ? "- Instruções de acesso: existem, mas NÃO podem ser enviadas agora (só no dia da entrada)." : "",
      c.linkGuia && `- Guia digital do hóspede: ${c.linkGuia}`,
    ];
    partes.push(linhas.filter(Boolean).join("\n"));
  }
  if (c.politica?.regras.length) {
    partes.push(
      `POLÍTICA DE CANCELAMENTO (${c.politica.nome}):\n` +
        [...c.politica.regras]
          .sort((a, b) => b.dias_antes - a.dias_antes)
          .map((x) => `- Cancelando com ${x.dias_antes} dia(s) ou mais de antecedência: reembolso de ${x.reembolso_pct}%`)
          .join("\n"),
    );
  }
  if (c.extras.length) {
    partes.push("SERVIÇOS EXTRAS QUE O HÓSPEDE PODE PEDIR:\n" + c.extras.map((e) => `- ${e.nome}: R$ ${Number(e.preco).toFixed(2)}${e.descricao ? ` — ${e.descricao}` : ""}`).join("\n"));
  }
  const kb = c.conhecimento.filter((k) => k.ativo && (!k.listing_id || k.listing_id === im?.id));
  if (kb.length) {
    partes.push("BASE DE CONHECIMENTO DA GESTORA (fonte confiável):\n" + kb.map((k, i) => `${i + 1}. P: ${k.pergunta}\n   R: ${k.resposta}`).join("\n"));
  }
  return partes.join("\n\n");
}

export function instrucoesDoAgente(cfg: AgenteCfg, empresa: string): string {
  return `Você é ${cfg.nome}, o agente de atendimento de ${empresa}, gestora de imóveis por temporada.
Sua tarefa: escrever respostas para a equipe enviar ao hóspede pelo chat (WhatsApp, Airbnb, Booking etc.).

Regras:
- Responda no idioma da última mensagem do hóspede.
- Tom ${TOM_TEXTO[cfg.tom]}. Mensagens de chat: sem formalidades longas, sem markdown, sem colchetes ou campos para preencher.
- Use apenas fatos do CONTEXTO. Nunca invente preços, horários, endereços, senhas, regras ou disponibilidade. Se faltar informação, diga com gentileza que vai verificar e explique no campo "observacao" o que a equipe precisa confirmar.
- Instruções de acesso (senha de porta, cofre, código) só podem aparecer se o CONTEXTO disser "pode enviar hoje".
- Não prometa reembolso, desconto, troca de datas ou entrada antecipada/saída tardia sem estar no CONTEXTO; ofereça verificar.
- Se o hóspede relatar problema (algo quebrado, sujeira, barulho, vazamento, falta de luz/água, não consegue entrar), peça desculpas, diga o que será feito e sugira uma tarefa.
- Em caso de risco à segurança ou à saúde, a primeira opção deve orientar a procurar ajuda (bombeiros 193, SAMU 192, polícia 190) e a equipe deve ser alertada.
${cfg.assinatura ? `- Quando for natural, assine como "${cfg.assinatura}".\n` : ""}${cfg.instrucoes ? `\nOrientações da gestora (siga, desde que não contrariem as regras acima):\n${cfg.instrucoes}\n` : ""}
Saída: responda SOMENTE com um JSON neste formato, sem texto antes ou depois:
{"sugestoes": ["opção 1 curta e direta", "opção 2 mais completa", "opção 3 com outra abordagem"],
 "observacao": "nota interna em português para a equipe, ou vazio",
 "urgencia": "nenhuma" | "baixa" | "alta",
 "sentimento": "positivo" | "neutro" | "negativo",
 "assunto": "tema em até 4 palavras, em português",
 "tarefa": null ou {"titulo": "o que a equipe deve fazer", "tipo": "manutencao" | "limpeza" | "vistoria" | "outro"}}
Urgência "alta": hóspede não consegue entrar, risco de segurança, vazamento, falta de energia/água, dano, reclamação grave ou ameaça de avaliação ruim.`;
}

export function pedidoDoUsuario(contexto: string, mensagem: string, rascunho?: string): string {
  return `CONTEXTO:\n${contexto}\n\nMENSAGEM DO HÓSPEDE (pode conter a conversa colada, a última mensagem é a que precisa de resposta):\n${mensagem.trim()}${
    rascunho?.trim() ? `\n\nRASCUNHO DA EQUIPE (melhore mantendo a intenção):\n${rascunho.trim()}` : ""
  }`;
}

/** Extrai e normaliza o JSON devolvido pela IA. */
export function interpretar(bruto: string): Resultado | null {
  const ini = bruto.indexOf("{");
  const fim = bruto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let o: { sugestoes?: unknown; observacao?: unknown; urgencia?: unknown; sentimento?: unknown; assunto?: unknown; tarefa?: unknown };
  try {
    o = JSON.parse(bruto.slice(ini, fim + 1)) as typeof o;
  } catch {
    return null;
  }
  const sugestoes = (Array.isArray(o.sugestoes) ? o.sugestoes : [])
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.trim())
    .slice(0, 3);
  if (!sugestoes.length) return null;
  const um = <T extends string>(v: unknown, ok: readonly T[], padrao: T): T => (ok.includes(v as T) ? (v as T) : padrao);
  const t = o.tarefa as { titulo?: unknown; tipo?: unknown } | null | undefined;
  return {
    sugestoes,
    observacao: typeof o.observacao === "string" ? o.observacao.trim() : "",
    urgencia: um(o.urgencia, ["nenhuma", "baixa", "alta"] as const, "nenhuma"),
    sentimento: um(o.sentimento, ["positivo", "neutro", "negativo"] as const, "neutro"),
    assunto: typeof o.assunto === "string" ? o.assunto.trim().slice(0, 60) : "",
    tarefa:
      t && typeof t.titulo === "string" && t.titulo.trim()
        ? { titulo: t.titulo.trim().slice(0, 140), tipo: um(t.tipo, ["manutencao", "limpeza", "vistoria", "outro"] as const, "manutencao") }
        : null,
  };
}

export function instrucoesAvaliacao(cfg: AgenteCfg, empresa: string): string {
  return `Você escreve a resposta PÚBLICA de ${empresa} a uma avaliação de hóspede num site de reservas.
- Idioma do comentário do hóspede (português se não houver comentário).
- Tom ${TOM_TEXTO[cfg.tom]}; 2 a 4 frases; agradeça pelo nome se houver.
- Nota boa: agradeça e cite algo específico do comentário. Nota baixa: reconheça o problema sem discutir, diga o que foi ou será melhorado, sem expor dados pessoais e sem prometer compensação.
- Nunca invente fatos que não estejam no comentário.${cfg.assinatura ? `\n- Assine como "${cfg.assinatura}".` : ""}
Saída: SOMENTE o texto da resposta, sem aspas.`;
}


/** Dicas do bairro em texto; aceita lista, texto solto ou valor vazio vindo do banco. */
export function dicasDoBairro(recs: unknown): string {
  if (typeof recs === "string") return recs.trim();
  if (!Array.isArray(recs)) return "";
  return recs
    .filter((x): x is { nome?: unknown; tipo?: unknown; descricao?: unknown } => !!x && typeof x === "object")
    .filter((x) => typeof x.nome === "string" && x.nome.trim())
    .map((x) => `${String(x.nome)}${x.tipo ? ` (${String(x.tipo)})` : ""}${x.descricao ? ` — ${String(x.descricao)}` : ""}`)
    .join("; ");
}
