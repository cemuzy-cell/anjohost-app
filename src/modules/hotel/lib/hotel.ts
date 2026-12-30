// Regras do modulo Hotel / Hostel (puras, sem banco): ocupacao, recepcao, cafe, conta e governanca.
import { addDays, diffDays } from "@/modules/reservas/lib/dates";

export type TipoQuarto = "privativo" | "dormitorio";
export type StatusHospedagem = "reservada" | "hospedado" | "finalizada" | "cancelada" | "no_show";
export type StatusGov = "sujo" | "limpando" | "limpo" | "inspecionado" | "bloqueado";
export type TipoGov = "arrumacao" | "troca_enxoval" | "saida" | "vistoria";
export type Categoria = "frigobar" | "bar" | "cafe" | "lavanderia" | "passeio" | "outros";

export type Quarto = {
  id: string; nome: string; tipo: TipoQuarto; andar: string | null; capacidade: number;
  diaria: number; cafe_incluso: boolean; descricao: string | null; ativo: boolean; ordem: number;
  listing_id?: string | null; // anuncio do channel manager ligado ao quarto privativo
};
export type Leito = { id: string; quarto_id: string; nome: string; ordem: number; ativo: boolean; listing_id?: string | null };
export type Hospedagem = {
  id: string; booking_id: string | null; quarto_id: string; leito_id: string | null;
  hospede: string; documento: string | null; telefone: string | null; email: string | null;
  pessoas: number; entrada: string; saida: string; canal: string; status: StatusHospedagem;
  cafe_incluso: boolean; diaria: number; observacoes: string | null;
  checkin_em: string | null; checkout_em: string | null; pago: boolean; forma_pagamento: string | null;
};
export type Item = { id: string; nome: string; categoria: Categoria; preco: number; ativo: boolean };
export type Consumo = {
  id: string; hospedagem_id: string; item_id: string | null; descricao: string; categoria: string;
  quantidade: number; valor_unit: number; lancado_por: string | null; created_at: string;
};
export type CafeRegistro = { id: string; hospedagem_id: string; data: string; pessoas: number; avulso: boolean };
export type Governanca = {
  id: string; quarto_id: string; data: string; tipo: TipoGov; status: StatusGov;
  responsavel: string | null; observacao: string | null;
};
export type ConfigHotel = {
  cafe_inicio: string; cafe_fim: string; cafe_preco_avulso: number; hora_checkin: string; hora_checkout: string;
};

export const CONFIG_PADRAO: ConfigHotel = { cafe_inicio: "07:00", cafe_fim: "10:30", cafe_preco_avulso: 0, hora_checkin: "14:00", hora_checkout: "11:00" };

export const CATEGORIAS: Record<Categoria, string> = {
  frigobar: "Frigobar", bar: "Bar", cafe: "Café", lavanderia: "Lavanderia", passeio: "Passeios", outros: "Outros",
};
export const STATUS_HOSP: Record<StatusHospedagem, string> = {
  reservada: "Reservada", hospedado: "Hospedado", finalizada: "Finalizada", cancelada: "Cancelada", no_show: "Não compareceu",
};
export const STATUS_GOV: Record<StatusGov, string> = {
  sujo: "Sujo", limpando: "Limpando", limpo: "Limpo", inspecionado: "Inspecionado", bloqueado: "Bloqueado",
};
export const TIPO_GOV: Record<TipoGov, string> = {
  arrumacao: "Arrumação", troca_enxoval: "Troca de enxoval", saida: "Limpeza de saída", vistoria: "Vistoria",
};

const ATIVA: StatusHospedagem[] = ["reservada", "hospedado"];
export const ativa = (h: Pick<Hospedagem, "status">) => ATIVA.includes(h.status);

export function noites(h: Pick<Hospedagem, "entrada" | "saida">): number {
  return Math.max(0, diffDays(h.entrada, h.saida));
}

/** Hospedagens que ocupam a noite de `dia` (entrada <= dia < saida). */
export function ocupandoNoite<T extends Pick<Hospedagem, "entrada" | "saida" | "status">>(hs: T[], dia: string): T[] {
  return hs.filter((h) => ativa(h) && h.entrada <= dia && dia < h.saida);
}

export function chegadas<T extends Pick<Hospedagem, "entrada" | "status">>(hs: T[], dia: string): T[] {
  return hs.filter((h) => h.entrada === dia && (h.status === "reservada" || h.status === "hospedado"));
}

export function saidas<T extends Pick<Hospedagem, "saida" | "status">>(hs: T[], dia: string): T[] {
  return hs.filter((h) => h.saida === dia && (h.status === "hospedado" || h.status === "reservada" || h.status === "finalizada"));
}

/** Unidades vendaveis: quarto privativo = 1 unidade; dormitorio = 1 unidade por leito. */
export function unidades(quartos: Quarto[], leitos: Leito[]): { quarto: Quarto; leito: Leito | null }[] {
  const out: { quarto: Quarto; leito: Leito | null }[] = [];
  for (const q of [...quartos].filter((x) => x.ativo).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }))) {
    if (q.tipo === "privativo") out.push({ quarto: q, leito: null });
    else for (const l of leitos.filter((x) => x.quarto_id === q.id && x.ativo).sort((a, b) => a.ordem - b.ordem)) out.push({ quarto: q, leito: l });
  }
  return out;
}

/** Ocupacao da noite: unidades ocupadas / total e hospedes na casa. */
export function ocupacao(quartos: Quarto[], leitos: Leito[], hs: Hospedagem[], dia: string) {
  const us = unidades(quartos, leitos);
  const noite = ocupandoNoite(hs, dia);
  const ocupadas = us.filter((u) => noite.some((h) => h.quarto_id === u.quarto.id && (u.leito ? h.leito_id === u.leito.id : true))).length;
  const hospedes = noite.reduce((s, h) => s + (h.pessoas || 1), 0);
  return { total: us.length, ocupadas, livres: us.length - ocupadas, pct: us.length ? Math.round((ocupadas / us.length) * 100) : 0, hospedes };
}

/** Quem pode ocupar a unidade no periodo (sem conflito com outra hospedagem ativa). */
export function unidadeLivre(hs: Hospedagem[], quartoId: string, leitoId: string | null, entrada: string, saida: string, ignorar?: string): boolean {
  return !hs.some((h) => h.id !== ignorar && ativa(h) && h.quarto_id === quartoId && (h.leito_id ?? null) === (leitoId ?? null) && h.entrada < saida && entrada < h.saida);
}

/**
 * Cafe da manha do dia: servido na manha seguinte a cada noite, ou seja, para quem
 * tem entrada < dia <= saida (inclui a manha do check-out).
 */
export function cafeDoDia(hs: Hospedagem[], dia: string) {
  const lista = hs.filter((h) => (h.status === "hospedado" || h.status === "reservada" || (h.status === "finalizada" && h.saida === dia)) && h.entrada < dia && dia <= h.saida);
  const inclusas = lista.filter((h) => h.cafe_incluso);
  const semCafe = lista.filter((h) => !h.cafe_incluso);
  return {
    lista,
    pessoasInclusas: inclusas.reduce((s, h) => s + (h.pessoas || 1), 0),
    pessoasSemCafe: semCafe.reduce((s, h) => s + (h.pessoas || 1), 0),
  };
}

/** Valor das diarias: quarto privativo cobra por quarto; leito de dormitorio cobra por leito. */
export function valorDiarias(h: Pick<Hospedagem, "entrada" | "saida" | "diaria">): number {
  return Math.round(h.diaria * noites(h) * 100) / 100;
}

export function totalConsumo(cs: Pick<Consumo, "quantidade" | "valor_unit">[]): number {
  return Math.round(cs.reduce((s, c) => s + c.quantidade * c.valor_unit, 0) * 100) / 100;
}

export function totalConta(h: Pick<Hospedagem, "entrada" | "saida" | "diaria">, cs: Pick<Consumo, "quantidade" | "valor_unit">[]) {
  const diarias = valorDiarias(h);
  const consumo = totalConsumo(cs);
  return { diarias, consumo, total: Math.round((diarias + consumo) * 100) / 100 };
}

/**
 * Tarefas de governanca sugeridas para o dia, por quarto:
 * - alguem sai hoje -> limpeza de saida;
 * - quarto ocupado na noite anterior e continua -> arrumacao (troca de enxoval a cada 3 noites).
 */
export function governancaDoDia(quartos: Quarto[], hs: Hospedagem[], dia: string): { quarto: Quarto; tipo: TipoGov; hospedes: number }[] {
  const out: { quarto: Quarto; tipo: TipoGov; hospedes: number }[] = [];
  const ontem = addDays(dia, -1);
  for (const q of quartos.filter((x) => x.ativo)) {
    const doQuarto = hs.filter((h) => h.quarto_id === q.id && h.status !== "cancelada" && h.status !== "no_show");
    const saem = doQuarto.filter((h) => h.saida === dia);
    const ficam = doQuarto.filter((h) => ativa(h) && h.entrada <= ontem && dia < h.saida);
    if (!saem.length && !ficam.length) continue;
    let tipo: TipoGov = "arrumacao";
    if (saem.length && (q.tipo === "privativo" || !ficam.length)) tipo = "saida";
    else if (ficam.some((h) => noites({ entrada: h.entrada, saida: dia }) % 3 === 0)) tipo = "troca_enxoval";
    out.push({ quarto: q, tipo, hospedes: [...saem, ...ficam].reduce((s, h) => s + (h.pessoas || 1), 0) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Reservas dos canais -> hospedagens do hotel
// ---------------------------------------------------------------------------------------------------

export type ReservaCanal = {
  id: string; listing_id: string; guest_name: string; guests: number | null; phone: string | null;
  channel: string; check_in: string; check_out: string; total: number | null; status: string; notes: string | null;
};
/** Onde uma reserva do canal entra no mapa. */
export type Alvo = { quarto_id: string; leito_id: string | null };
/**
 * fixo: um quarto privativo ou uma cama certa; uma_cama: qualquer cama livre do dormitorio
 * (anuncio "cama" com varias unidades); todas: o espaco inteiro (anuncio pai, ex. dormitorio
 * inteiro no Airbnb), uma hospedagem em cada cama/quarto.
 */
export type Vinculo = { modo?: "fixo" | "uma_cama" | "todas"; quarto_id: string; leito_id: string | null; alvos?: Alvo[] };

/** Canal do channel manager -> canal usado na recepcao do hotel. */
export function canalHotel(channel: string): string {
  const c = (channel || "").toLowerCase();
  if (c === "direto") return "site";
  if (["airbnb", "booking", "expedia", "decolar", "hostelworld", "whatsapp", "balcao", "site"].includes(c)) return c;
  return "outro";
}

export function statusPelaData(entrada: string, saida: string, hoje: string): StatusHospedagem {
  if (saida <= hoje) return "finalizada";
  if (entrada < hoje) return "hospedado";
  return "reservada";
}

export type PlanoImportacao = {
  criar: Omit<Hospedagem, "id">[];
  atualizar: { id: string; mudancas: Partial<Hospedagem> }[];
  semVinculo: number;
  semVaga: string[];
};

const ATIVAS: StatusHospedagem[] = ["reservada", "hospedado"];

/**
 * Compara as reservas dos canais com as hospedagens ja importadas (booking_id) e diz o que criar,
 * o que atualizar (datas, nome, hospedes) e o que cancelar. Hospedagens ja em check-in/finalizadas
 * so recebem cancelamento se ainda estiverem reservadas; nada que a recepcao ja mexeu e desfeito.
 * `ocupadas` sao as hospedagens ativas do periodo, usadas para escolher cama livre.
 */
export function planejarImportacao(
  reservas: ReservaCanal[], vinculos: Map<string, Vinculo>, existentes: Hospedagem[], quartos: Quarto[], hoje: string,
  ocupadas: Hospedagem[] = [],
): PlanoImportacao {
  const porBooking = new Map<string, Hospedagem[]>();
  for (const h of existentes) if (h.booking_id) porBooking.set(h.booking_id, [...(porBooking.get(h.booking_id) ?? []), h]);
  const ocup: Pick<Hospedagem, "quarto_id" | "leito_id" | "entrada" | "saida" | "status">[] = ocupadas.filter((h) => ATIVAS.includes(h.status));
  const livre = (a: Alvo, ent: string, sai: string) =>
    !ocup.some((h) => ATIVAS.includes(h.status) && h.quarto_id === a.quarto_id && (a.leito_id ? h.leito_id === a.leito_id : true) && h.entrada < sai && ent < h.saida);
  const plano: PlanoImportacao = { criar: [], atualizar: [], semVinculo: 0, semVaga: [] };
  for (const r of reservas) {
    const v = vinculos.get(r.listing_id);
    const jas = porBooking.get(r.id) ?? [];
    const cancelada = r.status === "cancelada";
    if (jas.length) {
      for (const ja of jas) {
        if (cancelada) {
          if (ja.status === "reservada") plano.atualizar.push({ id: ja.id, mudancas: { status: "cancelada" } });
          continue;
        }
        if (ja.status !== "reservada") continue;
        const m: Partial<Hospedagem> = {};
        if (ja.entrada !== r.check_in) m.entrada = r.check_in;
        if (ja.saida !== r.check_out) m.saida = r.check_out;
        if (ja.hospede !== r.guest_name) m.hospede = r.guest_name;
        if (!ja.leito_id && v?.modo !== "todas" && r.guests && ja.pessoas !== r.guests) m.pessoas = r.guests;
        if (Object.keys(m).length) plano.atualizar.push({ id: ja.id, mudancas: m });
      }
      continue;
    }
    if (cancelada) continue;
    if (!v) { plano.semVinculo++; continue; }
    const modo = v.modo ?? "fixo";
    const candidatos = v.alvos?.length ? v.alvos : [{ quarto_id: v.quarto_id, leito_id: v.leito_id }];
    let escolhidos: Alvo[];
    if (modo === "todas") escolhidos = candidatos;
    else if (modo === "uma_cama") {
      const a = candidatos.find((c) => livre(c, r.check_in, r.check_out));
      if (!a) { plano.semVaga.push(`${r.guest_name} (${r.check_in.slice(8, 10)}/${r.check_in.slice(5, 7)}): todas as camas ocupadas`); continue; }
      escolhidos = [a];
    } else escolhidos = [candidatos[0]!];

    const n = Math.max(1, diffDays(r.check_in, r.check_out));
    const status = statusPelaData(r.check_in, r.check_out, hoje);
    const canal = canalHotel(r.channel);
    const pagoNoCanal = status === "finalizada" && canal !== "site" && canal !== "outro";
    escolhidos.forEach((a, i) => {
      const q = quartos.find((x) => x.id === a.quarto_id);
      const total = r.total && r.total > 0 ? (modo === "todas" ? (i === 0 ? r.total : 0) : r.total) : null;
      const diaria = total != null ? Math.round((total / n) * 100) / 100 : modo === "todas" && i > 0 ? 0 : q?.diaria ?? 0;
      const pessoas = a.leito_id ? 1 : modo === "todas" ? (q?.capacidade ?? 1) : Math.max(1, r.guests ?? 1);
      plano.criar.push({
        booking_id: r.id, quarto_id: a.quarto_id, leito_id: a.leito_id, hospede: r.guest_name, documento: null,
        telefone: r.phone, email: null, pessoas, entrada: r.check_in, saida: r.check_out,
        canal, status, cafe_incluso: q?.cafe_incluso ?? true, diaria,
        observacoes: modo === "todas" ? [`Espaço inteiro (${r.guests ?? "?"} hóspede(s))`, r.notes].filter(Boolean).join(" · ") : r.notes,
        checkin_em: null, checkout_em: null,
        pago: pagoNoCanal, forma_pagamento: pagoNoCanal ? "Pago no canal" : null,
      });
      ocup.push({ quarto_id: a.quarto_id, leito_id: a.leito_id, entrada: r.check_in, saida: r.check_out, status: "reservada" });
    });
  }
  return plano;
}

/**
 * Monta os vinculos anuncio -> mapa. Quarto privativo ou cama ligados direto viram "fixo";
 * dormitorio ligado a um anuncio de cama vira "uma_cama"; o anuncio pai (espaco inteiro) cobre
 * todas as unidades ligadas aos anuncios filhos.
 */
export function montarVinculos(
  quartos: Quarto[], leitos: Leito[], anuncios: { id: string; pai_id: string | null }[],
): Map<string, Vinculo> {
  const vinc = new Map<string, Vinculo>();
  const camasDe = (qid: string) => leitos.filter((l) => l.quarto_id === qid && l.ativo).sort((a, b) => a.ordem - b.ordem).map((l) => ({ quarto_id: qid, leito_id: l.id }));
  for (const q of quartos) {
    if (!q.listing_id || !q.ativo) continue;
    if (q.tipo === "privativo") vinc.set(q.listing_id, { modo: "fixo", quarto_id: q.id, leito_id: null });
    else {
      const alvos = camasDe(q.id);
      if (alvos.length) vinc.set(q.listing_id, { modo: "uma_cama", quarto_id: q.id, leito_id: null, alvos });
    }
  }
  for (const l of leitos) if (l.listing_id && l.ativo) vinc.set(l.listing_id, { modo: "fixo", quarto_id: l.quarto_id, leito_id: l.id });
  for (const pai of anuncios) {
    if (vinc.has(pai.id)) continue;
    const filhos = anuncios.filter((a) => a.pai_id === pai.id);
    const alvos = filhos.flatMap((f) => { const v = vinc.get(f.id); return v ? (v.alvos ?? [{ quarto_id: v.quarto_id, leito_id: v.leito_id }]) : []; });
    if (alvos.length) vinc.set(pai.id, { modo: "todas", quarto_id: alvos[0]!.quarto_id, leito_id: null, alvos });
  }
  return vinc;
}

// ---------------------------------------------------------------------------------------------------
// Financeiro do hotel
// ---------------------------------------------------------------------------------------------------

const CONTA_RECEITA: StatusHospedagem[] = ["reservada", "hospedado", "finalizada", "no_show"];
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Noites da hospedagem dentro de [de, ate] (ate inclusivo, como noite). */
export function noitesNoPeriodo(h: Pick<Hospedagem, "entrada" | "saida">, de: string, ate: string): number {
  const ini = h.entrada > de ? h.entrada : de;
  const fimExcl = h.saida < addDays(ate, 1) ? h.saida : addDays(ate, 1);
  return Math.max(0, diffDays(ini, fimExcl));
}

export type ResumoFinanceiro = {
  dias: number; unidades: number; disponiveis: number; vendidas: number; ocupacao: number;
  diarias: number; consumo: number; total: number; adr: number; revpar: number;
  porCanal: { canal: string; noites: number; receita: number }[];
  porTipo: { tipo: TipoQuarto; noites: number; receita: number; disponiveis: number }[];
  porCategoria: { categoria: string; valor: number }[];
  porDia: { dia: string; ocupadas: number; pct: number; receita: number }[];
  recebido: number; aReceber: number; porForma: { forma: string; valor: number }[];
};

/**
 * Resultado do periodo pelo regime de competencia das noites: diaria entra no dia da noite,
 * consumo entra na data do lancamento. Recebido = contas pagas com check-out no periodo.
 */
export function resumoFinanceiro(quartos: Quarto[], leitos: Leito[], hs: Hospedagem[], consumos: Consumo[], de: string, ate: string): ResumoFinanceiro {
  const us = unidades(quartos, leitos);
  const dias = diffDays(de, addDays(ate, 1));
  const disponiveis = us.length * dias;
  const validas = hs.filter((h) => CONTA_RECEITA.includes(h.status));
  const tipoDe = (h: Hospedagem) => quartos.find((q) => q.id === h.quarto_id)?.tipo ?? "privativo";

  let vendidas = 0, diarias = 0;
  const canal = new Map<string, { noites: number; receita: number }>();
  const tipo = new Map<TipoQuarto, { noites: number; receita: number }>();
  for (const h of validas) {
    const n = noitesNoPeriodo(h, de, ate);
    if (!n) continue;
    vendidas += n; diarias += n * h.diaria;
    const c = canal.get(h.canal) ?? { noites: 0, receita: 0 }; c.noites += n; c.receita += n * h.diaria; canal.set(h.canal, c);
    const t = tipo.get(tipoDe(h)) ?? { noites: 0, receita: 0 }; t.noites += n; t.receita += n * h.diaria; tipo.set(tipoDe(h), t);
  }
  const noPeriodo = consumos.filter((c) => { const d = c.created_at.slice(0, 10); return d >= de && d <= ate; });
  const cat = new Map<string, number>();
  for (const c of noPeriodo) cat.set(c.categoria, (cat.get(c.categoria) ?? 0) + c.quantidade * c.valor_unit);
  const consumo = noPeriodo.reduce((s, c) => s + c.quantidade * c.valor_unit, 0);

  const porDia: ResumoFinanceiro["porDia"] = [];
  for (let d = de; d <= ate; d = addDays(d, 1)) {
    const noite = validas.filter((h) => h.entrada <= d && d < h.saida);
    porDia.push({ dia: d, ocupadas: noite.length, pct: us.length ? Math.round((noite.length / us.length) * 100) : 0, receita: r2(noite.reduce((s, h) => s + h.diaria, 0)) });
  }

  const consumoDe = (id: string) => consumos.filter((c) => c.hospedagem_id === id).reduce((s, c) => s + c.quantidade * c.valor_unit, 0);
  let recebido = 0, aReceber = 0;
  const forma = new Map<string, number>();
  for (const h of hs) {
    if (h.status === "cancelada") continue;
    const total = valorDiarias(h) + consumoDe(h.id);
    const saiu = h.saida >= de && h.saida <= addDays(ate, 1);
    if (h.pago && saiu) { recebido += total; const f = h.forma_pagamento || "Não informado"; forma.set(f, (forma.get(f) ?? 0) + total); }
    else if (!h.pago && (h.status === "hospedado" || (h.status === "finalizada" && saiu))) aReceber += total;
  }

  const porTipo = (["privativo", "dormitorio"] as TipoQuarto[]).map((t) => ({
    tipo: t, noites: tipo.get(t)?.noites ?? 0, receita: r2(tipo.get(t)?.receita ?? 0),
    disponiveis: us.filter((u) => u.quarto.tipo === t).length * dias,
  })).filter((x) => x.disponiveis > 0 || x.noites > 0);

  return {
    dias, unidades: us.length, disponiveis, vendidas,
    ocupacao: disponiveis ? Math.round((vendidas / disponiveis) * 1000) / 10 : 0,
    diarias: r2(diarias), consumo: r2(consumo), total: r2(diarias + consumo),
    adr: vendidas ? r2(diarias / vendidas) : 0, revpar: disponiveis ? r2(diarias / disponiveis) : 0,
    porCanal: [...canal].map(([k, v]) => ({ canal: k, noites: v.noites, receita: r2(v.receita) })).sort((a, b) => b.receita - a.receita),
    porTipo,
    porCategoria: [...cat].map(([k, v]) => ({ categoria: k, valor: r2(v) })).sort((a, b) => b.valor - a.valor),
    porDia, recebido: r2(recebido), aReceber: r2(aReceber),
    porForma: [...forma].map(([k, v]) => ({ forma: k, valor: r2(v) })).sort((a, b) => b.valor - a.valor),
  };
}
