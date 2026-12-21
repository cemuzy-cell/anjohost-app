// Agente de anuncio: revisa titulo, descricao e fotos e sugere melhorias.

export const CANAIS_ANUNCIO = { airbnb: "Airbnb", booking: "Booking", expedia: "Expedia", decolar: "Decolar", direto: "Site próprio" } as const;
export type CanalAnuncio = keyof typeof CANAIS_ANUNCIO;

/** Limite de caracteres do titulo por canal (Airbnb: 50). Nos outros, um titulo curto funciona melhor. */
export const LIMITE_TITULO: Record<CanalAnuncio, number> = { airbnb: 50, booking: 60, expedia: 60, decolar: 60, direto: 70 };

export type Revisao = {
  nota: number; // 0 a 10
  resumo: string;
  titulos: string[];
  descricao: string;
  pontosFortes: string[];
  melhorias: string[];
  fotos: { foto: number; nota: number; comentario: string }[];
  ordemFotos: number[];
  fotosQueFaltam: string[];
};

export function instrucoesAnuncio(canal: CanalAnuncio): string {
  const lim = LIMITE_TITULO[canal];
  return [
    `Você é especialista em anúncios de aluguel por temporada no Brasil e revisa um anúncio para o canal ${CANAIS_ANUNCIO[canal]}.`,
    "Objetivo: mais cliques e mais reservas, sem prometer o que o imóvel não tem.",
    "Regras:",
    `- Títulos com no máximo ${lim} caracteres, começando pelo maior atrativo real (vista, localização, diferencial).`,
    "- Use só informações dadas pelo anfitrião ou visíveis nas fotos. Não invente comodidades, distâncias, números, horários de check-in/check-out, regras da casa ou preços.",
    "- Onde faltar uma informação importante, escreva [preencher: o que falta] no texto, para o anfitrião completar.",
    "- Descrição em parágrafos curtos: abertura com o atrativo, o espaço, o que tem perto, regras e check-in. Sem emoji em excesso, sem CAIXA ALTA.",
    "- Nas fotos (numeradas a partir de 1, na ordem enviada), avalie luz, enquadramento, arrumação e se mostram o principal. A capa deve ser a foto mais forte.",
    "- Em português do Brasil.",
    "Responda SOMENTE com JSON válido, sem texto fora dele:",
    `{"nota":0-10,"resumo":"2 frases","titulos":["3 opções de até ${lim} caracteres"],"descricao":"descrição nova completa","pontosFortes":["..."],"melhorias":["ações práticas, em ordem de impacto"],"fotos":[{"foto":1,"nota":0-10,"comentario":"..."}],"ordemFotos":[3,1,2],"fotosQueFaltam":["..."]}`,
  ].join("\n");
}

export function pedidoAnuncio(a: { titulo: string; descricao: string; comodidades: string; local: string; publico: string; qtdFotos: number }): string {
  return [
    `Título atual: ${a.titulo.trim() || "(vazio)"}`,
    `Localização / bairro: ${a.local.trim() || "não informado"}`,
    `Público que quer atrair: ${a.publico.trim() || "não informado"}`,
    `Comodidades informadas: ${a.comodidades.trim() || "não informado"}`,
    `Fotos enviadas: ${a.qtdFotos}`,
    "",
    "Descrição atual:",
    a.descricao.trim() || "(vazia)",
  ].join("\n");
}

const nota = (v: unknown) => Math.max(0, Math.min(10, Math.round(Number(v) || 0)));
const lista = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, max) : []);

export function interpretarAnuncio(bruto: string, canal: CanalAnuncio, qtdFotos: number): Revisao | null {
  const m = bruto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const lim = LIMITE_TITULO[canal];
    const titulos = lista(j["titulos"], 5).map((t) => (t.length > lim ? t.slice(0, lim).replace(/\s+\S*$/, "").trim() : t));
    const descricao = String(j["descricao"] ?? "").trim();
    if (!titulos.length && !descricao) return null;
    const valida = (n: unknown) => Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= qtdFotos;
    const ordem = (Array.isArray(j["ordemFotos"]) ? j["ordemFotos"] : []).map(Number).filter(valida);
    return {
      nota: nota(j["nota"]),
      resumo: String(j["resumo"] ?? "").trim(),
      titulos,
      descricao,
      pontosFortes: lista(j["pontosFortes"], 8),
      melhorias: lista(j["melhorias"], 10),
      fotos: (Array.isArray(j["fotos"]) ? j["fotos"] : [])
        .map((f) => f as Record<string, unknown>)
        .filter((f) => valida(f["foto"]))
        .map((f) => ({ foto: Number(f["foto"]), nota: nota(f["nota"]), comentario: String(f["comentario"] ?? "").trim() }))
        .slice(0, qtdFotos),
      ordemFotos: [...new Set(ordem)],
      fotosQueFaltam: lista(j["fotosQueFaltam"], 8),
    };
  } catch {
    return null;
  }
}
