// Agente de precificacao: sugere preco e estadia minima por noite livre.
// Regras fixas (funcionam sem IA): fim de semana, feriados nacionais, Reveillon e Carnaval,
// ocupacao da carteira na data, antecedencia (ultima hora) e buracos entre reservas.
import { addDays, diffDays, parseKey, range, weekday } from "./dates";

export type ImovelPreco = {
  id: string; name: string; base_price: number; min_stay: number;
  regiao?: string | null; comodidades?: string | null; max_guests?: number | null; unidades?: number | null;
};
export type TarifaDia = { listing_id: string; date: string; price: number | null; min_stay: number | null; closed: boolean };
export type ReservaPreco = { listing_id: string; check_in: string; check_out: string; status: string };

export type Evento = { tipo: "reveillon" | "carnaval" | "feriado"; nome: string };

export type Sugestao = {
  listing_id: string;
  date: string;
  atual: number;
  sugerido: number;
  estadiaAtual: number;
  estadiaSugerida: number;
  variacao: number; // % sobre o preco atual
  motivos: string[];
  ocupacao: number; // 0..1, carteira na data
  origem: "regras" | "ia";
  antesAcrescimo?: number | undefined; // sugerido antes do acrescimo do periodo (Reveillon, Carnaval...)
};

/** Acrescimo de um periodo, em % sobre o preco sugerido (regras ou IA). imoveis vazio = todos. */
export type Acrescimo = { nome: string; de: string; ate: string; pct: number; imoveis?: string[] | null };

export type Regras = {
  fimDeSemana: number; // % sexta e sabado
  feriado: number;
  reveillon: number;
  carnaval: number;
  ocupacaoAlta: number; // % quando a carteira passa de 80%
  ocupacaoMedia: number; // % entre 60% e 80%
  ultimaHora: number; // % (negativo) noite livre a 3 dias ou menos
  baixaProcura: number; // % (negativo) carteira abaixo de 30% a 14 dias ou menos
  buraco: number; // % (negativo) noites soltas entre duas reservas
  pisoPct: number; // nunca abaixo deste % do preco base
};

export const REGRAS_PADRAO: Regras = {
  fimDeSemana: 15,
  feriado: 30,
  reveillon: 80,
  carnaval: 60,
  ocupacaoAlta: 15,
  ocupacaoMedia: 8,
  ultimaHora: -15,
  baixaProcura: -10,
  buraco: -10,
  pisoPct: 60,
};

/** Domingo de Pascoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Feriados nacionais do ano (data do feriado). */
export function feriados(ano: number): { data: string; nome: string }[] {
  const p = pascoa(ano);
  const fixo = (md: string, nome: string) => ({ data: `${ano}-${md}`, nome });
  return [
    fixo("01-01", "Confraternização Universal"),
    { data: addDays(p, -2), nome: "Sexta-feira Santa" },
    fixo("04-21", "Tiradentes"),
    fixo("05-01", "Dia do Trabalho"),
    { data: addDays(p, 60), nome: "Corpus Christi" },
    fixo("09-07", "Independência"),
    fixo("10-12", "Nossa Senhora Aparecida"),
    fixo("11-02", "Finados"),
    fixo("11-15", "Proclamação da República"),
    fixo("11-20", "Consciência Negra"),
    fixo("12-25", "Natal"),
  ];
}

/** Noites afetadas por um feriado: a vespera e o feriado, esticando para o fim de semana quando cai perto dele. */
export function noitesDoFeriado(data: string): string[] {
  const w = weekday(data);
  if (w === 1) return range(addDays(data, -3), 3); // segunda: sex, sab, dom
  if (w === 2) return range(addDays(data, -4), 4); // terca (emenda): sex a seg
  if (w === 4) return range(addDays(data, -1), 4); // quinta (emenda): qua a sab
  if (w === 5) return range(addDays(data, -1), 3); // sexta: qui, sex, sab
  if (w === 6) return range(addDays(data, -1), 2); // sabado: sex, sab
  if (w === 0) return range(addDays(data, -2), 2); // domingo: sex, sab
  return [addDays(data, -1), data];
}

/** Mapa noite -> evento (o mais forte vence). */
export function eventos(de: string, ate: string): Map<string, Evento> {
  const out = new Map<string, Evento>();
  const peso = { reveillon: 3, carnaval: 2, feriado: 1 } as const;
  const por = (noite: string, ev: Evento) => {
    if (noite < de || noite > ate) return;
    const atual = out.get(noite);
    if (!atual || peso[ev.tipo] > peso[atual.tipo]) out.set(noite, ev);
  };
  const a0 = parseKey(de).getUTCFullYear();
  const a1 = parseKey(ate).getUTCFullYear();
  for (let ano = a0 - 1; ano <= a1; ano++) {
    for (const f of feriados(ano)) for (const n of noitesDoFeriado(f.data)) por(n, { tipo: "feriado", nome: f.nome });
    const p = pascoa(ano);
    for (const n of range(addDays(p, -50), 5)) por(n, { tipo: "carnaval", nome: "Carnaval" }); // sabado a terca + quarta de cinzas
    for (const n of range(`${ano}-12-28`, 5)) por(n, { tipo: "reveillon", nome: "Réveillon" }); // 28/12 a 01/01
  }
  return out;
}

const arred = (v: number) => Math.max(0, Math.round(v / 5) * 5);

/** Noites livres de um imovel que formam um buraco curto (1 ou 2 noites) entre duas reservas. */
export function buracos(listingId: string, reservas: ReservaPreco[], maximo = 2): Map<string, number> {
  const rs = reservas
    .filter((r) => r.listing_id === listingId && r.status !== "cancelada")
    .sort((a, b) => a.check_in.localeCompare(b.check_in));
  const out = new Map<string, number>();
  for (let i = 0; i + 1 < rs.length; i++) {
    const fim = rs[i]!.check_out;
    const proximo = rs[i + 1]!.check_in;
    const n = diffDays(fim, proximo);
    if (n >= 1 && n <= maximo) for (const d of range(fim, n)) out.set(d, n);
  }
  return out;
}

export function ocupado(listingId: string, data: string, reservas: ReservaPreco[]): boolean {
  return reservas.some((r) => r.listing_id === listingId && r.status !== "cancelada" && r.check_in <= data && r.check_out > data);
}

/** Sugestoes para as noites livres e abertas de cada imovel no periodo. */
export function sugerir(args: {
  hoje: string;
  de: string;
  dias: number;
  imoveis: ImovelPreco[];
  tarifas: TarifaDia[];
  reservas: ReservaPreco[];
  carteira?: number; // total de imoveis ativos (para a ocupacao); padrao = imoveis.length
  regras?: Regras;
}): Sugestao[] {
  const regras = args.regras ?? REGRAS_PADRAO;
  const datas = range(args.de, args.dias);
  const ate = datas[datas.length - 1] ?? args.de;
  const ev = eventos(args.de, ate);
  const tarifa = new Map(args.tarifas.map((t) => [`${t.listing_id}|${t.date}`, t]));
  const total = Math.max(1, args.carteira ?? args.imoveis.length);
  const ocupacao = new Map<string, number>();
  for (const d of datas) {
    const ids = new Set(args.reservas.filter((r) => r.status !== "cancelada" && r.check_in <= d && r.check_out > d).map((r) => r.listing_id));
    ocupacao.set(d, Math.min(1, ids.size / total));
  }

  const out: Sugestao[] = [];
  for (const im of args.imoveis) {
    const gaps = buracos(im.id, args.reservas);
    for (const d of datas) {
      if (d < args.hoje) continue;
      const t = tarifa.get(`${im.id}|${d}`);
      if (t?.closed || ocupado(im.id, d, args.reservas)) continue;
      const atual = t?.price ?? im.base_price;
      const estadiaAtual = t?.min_stay ?? im.min_stay;
      if (!(im.base_price > 0) && !(atual > 0)) continue;

      const base = im.base_price > 0 ? im.base_price : atual;
      let pct = 0;
      let estadia = im.min_stay;
      const motivos: string[] = [];
      const w = weekday(d);
      const e = ev.get(d);
      const occ = ocupacao.get(d) ?? 0;
      const antecedencia = diffDays(args.hoje, d);
      const gap = gaps.get(d);

      if (e?.tipo === "reveillon") {
        pct += regras.reveillon;
        estadia = Math.max(estadia, 4);
        motivos.push(`Réveillon +${regras.reveillon}%`);
      } else if (e?.tipo === "carnaval") {
        pct += regras.carnaval;
        estadia = Math.max(estadia, 3);
        motivos.push(`Carnaval +${regras.carnaval}%`);
      } else if (e) {
        pct += regras.feriado;
        estadia = Math.max(estadia, 2);
        motivos.push(`${e.nome} +${regras.feriado}%`);
      } else if (w === 5 || w === 6) {
        pct += regras.fimDeSemana;
        estadia = Math.max(estadia, 2);
        motivos.push(`Fim de semana +${regras.fimDeSemana}%`);
      }

      if (occ >= 0.8) {
        pct += regras.ocupacaoAlta;
        motivos.push(`Carteira ${Math.round(occ * 100)}% ocupada +${regras.ocupacaoAlta}%`);
      } else if (occ >= 0.6) {
        pct += regras.ocupacaoMedia;
        motivos.push(`Carteira ${Math.round(occ * 100)}% ocupada +${regras.ocupacaoMedia}%`);
      } else if (!e && occ <= 0.3 && antecedencia <= 14 && antecedencia > 3) {
        pct += regras.baixaProcura;
        motivos.push(`Pouca procura a ${antecedencia} dias ${regras.baixaProcura}%`);
      }

      if (!e && antecedencia <= 3) {
        pct += regras.ultimaHora;
        estadia = 1;
        motivos.push(`Última hora ${regras.ultimaHora}%`);
      }

      if (gap) {
        if (!e) pct += regras.buraco;
        estadia = Math.min(estadia, gap);
        motivos.push(e ? `Buraco de ${gap} noite(s): estadia mínima ${gap}` : `Buraco de ${gap} noite(s) ${regras.buraco}%`);
      }

      const piso = arred((base * regras.pisoPct) / 100);
      let sugerido = arred(base * (1 + pct / 100));
      if (sugerido < piso) {
        sugerido = piso;
        motivos.push(`Piso de ${regras.pisoPct}% do preço base`);
      }
      if (!motivos.length) motivos.push("Preço base");
      out.push({
        listing_id: im.id,
        date: d,
        atual,
        sugerido,
        estadiaAtual,
        estadiaSugerida: Math.max(1, estadia),
        variacao: atual > 0 ? Math.round(((sugerido - atual) / atual) * 100) : 0,
        motivos,
        ocupacao: occ,
        origem: "regras",
      });
    }
  }
  return out;
}

/** So o que muda (preco ou estadia minima). */
export const mudou = (s: Sugestao) => s.sugerido !== s.atual || s.estadiaSugerida !== s.estadiaAtual;

// ---------- IA ----------

export type AjusteIa = { listing_id: string; date: string; preco: number; estadia_minima: number; motivo: string };
export type AnaliseIa = { resumo: string; ajustes: AjusteIa[] };

export function instrucoesPrecificacao(): string {
  return [
    "Você é o agente de precificação da Anjo Host, especialista em aluguel por temporada no Brasil.",
    "Recebe as sugestões feitas por regras (fim de semana, feriados, ocupação da carteira, antecedência, buracos) e revisa.",
    "Ajuste só o que tiver motivo claro nos dados (ritmo de reservas, preço muito fora do histórico, sequência estranha de preços, eventos que as regras não pegaram).",
    "Não invente eventos locais. Se citar um evento, diga que precisa ser confirmado.",
    "Leve em conta a região e as comodidades de cada imóvel: alta e baixa temporada típicas do destino (ex.: serra/trilhas x praia), feriados e férias escolares, e o padrão do imóvel frente à concorrência local.",
    "Em hostel, o preço de anúncio de cama é por cama/noite; quarto e espaço inteiro valem pelo quarto.",
    "Nunca sugira preço abaixo de 60% do preço base do imóvel.",
    "Responda SOMENTE com JSON válido, sem texto fora dele, neste formato:",
    '{"resumo":"2 a 4 frases em português sobre a estratégia","ajustes":[{"listing_id":"...","date":"AAAA-MM-DD","preco":123,"estadia_minima":2,"motivo":"curto"}]}',
    "No máximo 40 ajustes. Se as regras já estão boas, devolva ajustes vazio e explique no resumo.",
  ].join("\n");
}

export function pedidoPrecificacao(args: { hoje: string; imoveis: ImovelPreco[]; sugestoes: Sugestao[]; reservasRecentes: number; diariaMedia: number | null }): string {
  const nomes = new Map(args.imoveis.map((i) => [i.id, i]));
  const linhas = args.sugestoes.slice(0, 180).map((s) => {
    const im = nomes.get(s.listing_id);
    return `${s.listing_id}|${im?.name ?? ""}|${s.date}|base ${im?.base_price ?? ""}|atual ${s.atual}|sugerido ${s.sugerido}|estadia ${s.estadiaSugerida}|carteira ${Math.round(s.ocupacao * 100)}%|${s.motivos.join("; ")}`;
  });
  const fichas = args.imoveis
    .filter((i) => i.regiao || i.comodidades)
    .map((i) => `${i.id}|${i.name}|${i.regiao ?? ""}|${i.comodidades ?? ""}|hóspedes ${i.max_guests ?? "?"}|unidades ${i.unidades ?? 1}`);
  return [
    `Hoje: ${args.hoje}`,
    ...(fichas.length ? ["Imóveis (listing_id|nome|região|comodidades|hóspedes|unidades à venda):", ...fichas] : []),
    `Reservas criadas nos últimos 30 dias: ${args.reservasRecentes}`,
    `Diária média das reservas dos últimos 90 dias: ${args.diariaMedia == null ? "sem dados" : args.diariaMedia.toFixed(0)}`,
    "Noites livres (listing_id|imóvel|data|base|atual|sugerido|estadia|ocupação da carteira|motivos):",
    ...linhas,
  ].join("\n");
}

export function interpretarPrecificacao(bruto: string, validos: Sugestao[], imoveis: ImovelPreco[]): AnaliseIa | null {
  const m = bruto.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { resumo?: unknown; ajustes?: unknown };
    const chaves = new Set(validos.map((s) => `${s.listing_id}|${s.date}`));
    const base = new Map(imoveis.map((i) => [i.id, i.base_price]));
    const ajustes = (Array.isArray(j.ajustes) ? j.ajustes : [])
      .map((a) => a as Record<string, unknown>)
      .map((a) => ({
        listing_id: String(a["listing_id"] ?? ""),
        date: String(a["date"] ?? ""),
        preco: arred(Number(a["preco"])),
        estadia_minima: Math.max(1, Math.round(Number(a["estadia_minima"]) || 1)),
        motivo: String(a["motivo"] ?? "").slice(0, 160),
      }))
      .filter((a) => chaves.has(`${a.listing_id}|${a.date}`) && a.preco > 0)
      .map((a) => ({ ...a, preco: Math.max(a.preco, arred(((base.get(a.listing_id) ?? 0) * REGRAS_PADRAO.pisoPct) / 100)) }))
      .slice(0, 40);
    return { resumo: String(j.resumo ?? "").trim(), ajustes };
  } catch {
    return null;
  }
}

/** Junta os ajustes da IA as sugestoes das regras. */
export function aplicarIa(sugestoes: Sugestao[], ajustes: AjusteIa[]): Sugestao[] {
  const por = new Map(ajustes.map((a) => [`${a.listing_id}|${a.date}`, a]));
  return sugestoes.map((s) => {
    const a = por.get(`${s.listing_id}|${s.date}`);
    if (!a) return s;
    return {
      ...s,
      antesAcrescimo: undefined,
      sugerido: a.preco,
      estadiaSugerida: a.estadia_minima,
      variacao: s.atual > 0 ? Math.round(((a.preco - s.atual) / s.atual) * 100) : 0,
      motivos: [...s.motivos, `IA: ${a.motivo}`],
      origem: "ia",
    };
  });
}


/**
 * Aplica os acrescimos dos periodos em cima do sugerido (depois das regras, da IA e do minimo/maximo).
 * Pode ser chamada de novo sem acumular: parte sempre do sugerido antes do acrescimo.
 */
export function aplicarAcrescimos(sugestoes: Sugestao[], acrescimos: Acrescimo[]): Sugestao[] {
  if (!acrescimos.length) return sugestoes;
  return sugestoes.map((s) => {
    const base = s.antesAcrescimo ?? s.sugerido;
    const motivos = s.motivos.filter((m) => !m.startsWith("Acréscimo "));
    const a = acrescimos.find((x) => x.de <= s.date && s.date <= x.ate && (!x.imoveis?.length || x.imoveis.includes(s.listing_id)));
    if (!a) return s.antesAcrescimo == null ? s : { ...s, sugerido: base, antesAcrescimo: undefined, motivos };
    const sugerido = arred(base * (1 + a.pct / 100));
    return {
      ...s,
      sugerido,
      antesAcrescimo: base,
      variacao: s.atual > 0 ? Math.round(((sugerido - s.atual) / s.atual) * 100) : 0,
      motivos: [...motivos, `Acréscimo ${a.nome} +${a.pct}% sobre o sugerido`],
    };
  });
}

// ---------------------------------------------------------------------------------------------------
// Preco base pela IA: regiao, comodidades, historico e concorrencia
// ---------------------------------------------------------------------------------------------------

export type HistoricoPreco = { noites: number; adr: number | null; adrFds: number | null; ocupacao: number | null; porMes: string };
export type ImovelBase = ImovelPreco & { historico: HistoricoPreco };
export type PrecoBaseIa = {
  listing_id: string; preco_base: number; minimo: number; maximo: number; alta: number; baixa: number;
  fim_de_semana_pct: number; justificativa: string;
};
export type AnalisePrecoBase = { resumo: string; temporadas: string; precos: PrecoBaseIa[]; fontes: string[] };

export function instrucoesPrecoBase(): string {
  return [
    "Você é o agente de precificação da Anjo Host, especialista em hospedagem de temporada, pousadas e hostels no Brasil.",
    "Sua tarefa: definir o PREÇO BASE (diária de referência em dia de semana de média temporada), o mínimo, o máximo e os preços de alta e baixa temporada de cada anúncio.",
    "Use, nesta ordem: 1) o histórico real de diárias e ocupação do próprio anúncio; 2) a região e as comodidades; 3) preços de concorrentes parecidos no mesmo destino, pesquisando na web quando puder.",
    "O preço base atual pode ser um valor provisório (ex.: 5000 para ninguém reservar) — ignore-o se estiver fora da realidade.",
    "Em anúncio de cama de dormitório o preço é por cama/noite. Em quarto ou espaço inteiro, pelo quarto/noite; espaço inteiro de dormitório deve ficar abaixo da soma das camas vendidas separadas, mas acima de ~70% dela.",
    "Ocupação baixa no histórico pede preço competitivo; ocupação alta permite subir.",
    "Não invente dados. Se usar preço de concorrente, cite o nome e a fonte. Arredonde para múltiplos de 5.",
    "Responda SOMENTE com JSON válido, sem texto fora dele, neste formato:",
    '{"resumo":"3 a 5 frases","temporadas":"alta e baixa temporada de cada região, em 1 a 3 frases","precos":[{"listing_id":"...","preco_base":100,"minimo":70,"maximo":200,"alta":140,"baixa":80,"fim_de_semana_pct":15,"justificativa":"curta"}],"fontes":["https://..."]}',
  ].join("\n");
}

export function pedidoPrecoBase(args: { hoje: string; imoveis: ImovelBase[] }): string {
  return [
    `Hoje: ${args.hoje}`,
    "Anúncios (listing_id|nome|região|comodidades|hóspedes|unidades à venda|preço base atual|histórico 12 meses: noites vendidas, diária média, diária média sex-sáb, ocupação, diária média por mês):",
    ...args.imoveis.map((i) => {
      const h = i.historico;
      return [
        i.id, i.name, i.regiao ?? "região não informada", i.comodidades ?? "comodidades não informadas", i.max_guests ?? "?", i.unidades ?? 1, i.base_price,
        `noites ${h.noites}`, `diária ${h.adr == null ? "-" : h.adr.toFixed(0)}`, `fds ${h.adrFds == null ? "-" : h.adrFds.toFixed(0)}`,
        `ocupação ${h.ocupacao == null ? "-" : `${h.ocupacao.toFixed(0)}%`}`, h.porMes || "sem histórico",
      ].join("|");
    }),
  ].join("\n");
}

export function interpretarPrecoBase(bruto: string, imoveis: ImovelPreco[]): AnalisePrecoBase | null {
  const m = bruto.match(/\{[\s\S]*"precos"[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { resumo?: unknown; temporadas?: unknown; precos?: unknown; fontes?: unknown };
    const ids = new Set(imoveis.map((i) => i.id));
    const n = (v: unknown) => arred(Number(v) || 0);
    const precos = (Array.isArray(j.precos) ? j.precos : [])
      .map((a) => a as Record<string, unknown>)
      .map((a) => {
        const base = n(a["preco_base"]);
        const minimo = Math.min(base, n(a["minimo"]) || arred(base * 0.7));
        const maximo = Math.max(base, n(a["maximo"]) || arred(base * 2));
        return {
          listing_id: String(a["listing_id"] ?? ""),
          preco_base: base,
          minimo,
          maximo,
          alta: Math.min(maximo, Math.max(base, n(a["alta"]) || base)),
          baixa: Math.max(minimo, Math.min(base, n(a["baixa"]) || base)),
          fim_de_semana_pct: Math.max(0, Math.min(60, Math.round(Number(a["fim_de_semana_pct"]) || 0))),
          justificativa: String(a["justificativa"] ?? "").slice(0, 400),
        };
      })
      .filter((a) => ids.has(a.listing_id) && a.preco_base > 0);
    const fontes = (Array.isArray(j.fontes) ? j.fontes : []).map(String).filter((u) => /^https?:\/\//.test(u)).slice(0, 10);
    return { resumo: String(j.resumo ?? "").trim(), temporadas: String(j.temporadas ?? "").trim(), precos, fontes };
  } catch {
    return null;
  }
}

/** Resume o historico de reservas de um anuncio (ultimos 12 meses) para a IA. */
export function resumirHistorico(
  reservas: { check_in: string; check_out: string; total: number | null }[], unidades: number, hoje: string,
): HistoricoPreco {
  const ini = Date.parse(hoje) - 365 * 864e5;
  let noites = 0, receita = 0, nFds = 0, rFds = 0;
  const mes = new Map<string, [number, number]>();
  for (const r of reservas) {
    if (r.total == null) continue;
    const a = Date.parse(r.check_in), b = Date.parse(r.check_out);
    const n = Math.round((b - a) / 864e5);
    if (n <= 0) continue;
    const diaria = Number(r.total) / n;
    for (let i = 0; i < n; i++) {
      const t = a + i * 864e5;
      if (t < ini || t >= Date.parse(hoje)) continue;
      const d = new Date(t);
      noites++; receita += diaria;
      if (d.getUTCDay() === 5 || d.getUTCDay() === 6) { nFds++; rFds += diaria; }
      const k = d.toISOString().slice(5, 7);
      const v = mes.get(k) ?? [0, 0];
      mes.set(k, [v[0] + 1, v[1] + diaria]);
    }
  }
  const porMes = [...mes.entries()].sort().map(([k, [q, v]]) => `${k}:${(v / q).toFixed(0)}(${q})`).join(" ");
  return {
    noites,
    adr: noites ? receita / noites : null,
    adrFds: nFds ? rFds / nFds : null,
    ocupacao: noites ? (noites / (365 * Math.max(1, unidades))) * 100 : null,
    porMes,
  };
}
