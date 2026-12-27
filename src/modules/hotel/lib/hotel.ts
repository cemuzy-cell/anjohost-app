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
};
export type Leito = { id: string; quarto_id: string; nome: string; ordem: number; ativo: boolean };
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
