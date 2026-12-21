// Agente de ocorrencias: recebe o problema e devolve plano de acao, prazos e mensagens prontas.

export const TIPOS_OCORRENCIA = {
  dano: "Dano no imóvel",
  checkout: "Hóspede não sai / check-out atrasado",
  reclamacao: "Reclamação do hóspede",
  avaliacao: "Avaliação injusta",
  reembolso: "Cancelamento ou reembolso",
  condominio: "Barulho, vizinhos ou condomínio",
  regras: "Quebra de regras (festa, pessoas a mais, fumo, pet)",
  acesso: "Problema de acesso ou chave",
  manutencao: "Pane ou manutenção urgente",
  plataforma: "Disputa com a plataforma",
  outro: "Outro",
} as const;
export type TipoOcorrencia = keyof typeof TIPOS_OCORRENCIA;

export const STATUS_OCORRENCIA = { aberta: "Aberta", andamento: "Em andamento", resolvida: "Resolvida" } as const;
export type StatusOcorrencia = keyof typeof STATUS_OCORRENCIA;

export type Plano = {
  resumo: string;
  gravidade: "baixa" | "media" | "alta";
  passos: string[];
  prazos: { acao: string; prazo: string }[];
  provas: string[];
  mensagens: { para: "hospede" | "plataforma" | "proprietario" | "condominio" | "equipe"; texto: string }[];
  alerta: string;
};

export const DESTINO: Record<Plano["mensagens"][number]["para"], string> = {
  hospede: "Hóspede",
  plataforma: "Plataforma",
  proprietario: "Proprietário",
  condominio: "Condomínio",
  equipe: "Equipe",
};

export function instrucoesOcorrencia(empresa: string): string {
  return [
    `Você é o mentor de ocorrências da ${empresa}, com experiência real em aluguel por temporada no Brasil (Airbnb, Booking, Expedia, Decolar e reservas diretas).`,
    "Seu trabalho: dizer ao anfitrião exatamente o que fazer agora, em ordem, com calma e firmeza.",
    "Regras:",
    "- Primeiro a segurança das pessoas e do imóvel; depois provas; depois plataforma; depois cobrança.",
    "- Peça provas concretas: fotos e vídeos com data, notas fiscais, orçamentos, prints das conversas dentro da plataforma.",
    "- Toda conversa com o hóspede deve ficar registrada dentro da plataforma da reserva.",
    "- Prazos de plataforma: no Airbnb o pedido de reembolso por dano (AirCover para anfitriões) deve ser aberto em até 14 dias após o check-out. Para outras plataformas, diga para confirmar o prazo na central de ajuda e não invente números.",
    "- Nunca oriente nada ilegal: não trancar o hóspede, não cortar luz ou água, não reter documentos, não entrar no imóvel ocupado sem combinar. Em ameaça ou violência: polícia (190).",
    "- Não prometa resultado de disputa nem remoção de avaliação: diga o que aumenta a chance.",
    "- Mensagens educadas, curtas, objetivas, em português do Brasil (em inglês ou espanhol só se o hóspede escreveu nessa língua).",
    "- Não invente dados que não foram informados; use [colchetes] para o que o anfitrião precisa preencher.",
    "Responda SOMENTE com JSON válido, sem texto fora dele:",
    '{"resumo":"1-2 frases","gravidade":"baixa|media|alta","passos":["..."],"prazos":[{"acao":"...","prazo":"hoje até 18h | em 24h | até 14 dias após o check-out ..."}],"provas":["..."],"mensagens":[{"para":"hospede|plataforma|proprietario|condominio|equipe","texto":"..."}],"alerta":"o maior risco agora, ou vazio"}',
    "Entre 3 e 8 passos. Só inclua mensagens que façam sentido para o caso.",
  ].join("\n");
}

export function pedidoOcorrencia(args: {
  tipo: TipoOcorrencia;
  descricao: string;
  canal?: string | null;
  imovel?: string | null;
  reserva?: { hospede: string; check_in: string; check_out: string; total: number | null } | null;
  hoje: string;
}): string {
  const r = args.reserva;
  return [
    `Hoje: ${args.hoje}`,
    `Tipo: ${TIPOS_OCORRENCIA[args.tipo]}`,
    `Canal da reserva: ${args.canal || "não informado"}`,
    `Imóvel: ${args.imovel || "não informado"}`,
    r ? `Reserva: ${r.hospede}, entrada ${r.check_in}, saída ${r.check_out}${r.total != null ? `, total R$ ${r.total}` : ""}` : "Reserva: não vinculada",
    "",
    "O que aconteceu, nas palavras do anfitrião:",
    args.descricao.trim(),
  ].join("\n");
}

const PARA = new Set(Object.keys(DESTINO));
const lista = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, max) : []);

export function interpretarOcorrencia(bruto: string): Plano | null {
  const m = bruto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const g = String(j["gravidade"] ?? "media");
    const passos = lista(j["passos"], 10);
    if (!passos.length) return null;
    return {
      resumo: String(j["resumo"] ?? "").trim(),
      gravidade: g === "alta" || g === "baixa" ? g : "media",
      passos,
      prazos: (Array.isArray(j["prazos"]) ? j["prazos"] : [])
        .map((p) => p as Record<string, unknown>)
        .map((p) => ({ acao: String(p["acao"] ?? "").trim(), prazo: String(p["prazo"] ?? "").trim() }))
        .filter((p) => p.acao)
        .slice(0, 8),
      provas: lista(j["provas"], 10),
      mensagens: (Array.isArray(j["mensagens"]) ? j["mensagens"] : [])
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ para: String(x["para"] ?? "") as Plano["mensagens"][number]["para"], texto: String(x["texto"] ?? "").trim() }))
        .filter((x) => PARA.has(x.para) && x.texto)
        .slice(0, 5),
      alerta: String(j["alerta"] ?? "").trim(),
    };
  } catch {
    return null;
  }
}
