// Regras de reserva (como na Guesty): hóspede extra, margem por canal, estadia mínima por período/dia da semana,
// máximo de noites e dias sem entrada/saída. Funções puras, usadas no app (cotação) e no servidor (Channex).
import { addDays, weekday } from "./dates";

export type RegrasImovel = {
  id: string;
  base_price: number;
  min_stay: number;
  max_guests: number | null;
  hospedes_incluidos: number | null;
  valor_hospede_extra: number;
  max_noites: number | null;
  sem_checkin: number[];
  sem_checkout: number[];
};

export type RegraEstadia = {
  id: string;
  nome: string;
  imoveis: string[];
  de: string | null;
  ate: string | null;
  dias_semana: number[];
  min_noites: number;
  ativo: boolean;
};

export const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** A regra vale para este imóvel nesta data de chegada? */
export function regraVale(r: RegraEstadia, listingId: string, data: string): boolean {
  if (!r.ativo) return false;
  if (r.imoveis.length && !r.imoveis.includes(listingId)) return false;
  if (r.de && data < r.de) return false;
  if (r.ate && data > r.ate) return false;
  if (r.dias_semana.length && !r.dias_semana.includes(weekday(data))) return false;
  return true;
}

/**
 * Estadia mínima para chegada na data. Ordem: valor gravado na data (manual ou do agente de preços),
 * depois a maior regra que vale, depois o mínimo do imóvel.
 */
export function estadiaMinima(im: Pick<RegrasImovel, "id" | "min_stay">, data: string, regras: RegraEstadia[], daData?: number | null): number {
  if (daData != null && daData > 0) return daData;
  const valem = regras.filter((r) => regraVale(r, im.id, data)).map((r) => r.min_noites);
  return Math.max(1, valem.length ? Math.max(...valem) : im.min_stay || 1);
}

export function semEntrada(im: Pick<RegrasImovel, "sem_checkin">, data: string): boolean {
  return (im.sem_checkin ?? []).includes(weekday(data));
}
export function semSaida(im: Pick<RegrasImovel, "sem_checkout">, data: string): boolean {
  return (im.sem_checkout ?? []).includes(weekday(data));
}

/** Hóspedes incluídos na diária (padrão: a capacidade, ou seja, sem cobrança extra). */
export function incluidos(im: Pick<RegrasImovel, "hospedes_incluidos" | "max_guests">): number {
  const cap = Math.max(1, im.max_guests ?? 2);
  return Math.min(cap, Math.max(1, im.hospedes_incluidos ?? cap));
}

/** Valor por noite para N hóspedes, a partir da diária do hóspede incluído. */
export function diariaPorHospedes(im: Pick<RegrasImovel, "hospedes_incluidos" | "max_guests" | "valor_hospede_extra">, diaria: number, hospedes: number): number {
  const extra = Math.max(0, hospedes - incluidos(im));
  return Math.round((diaria + extra * Number(im.valor_hospede_extra || 0)) * 100) / 100;
}

/** Diária publicada num canal com a margem dele. */
export function comMargem(diaria: number, markupPct: number): number {
  return Math.round(diaria * (1 + (markupPct || 0) / 100) * 100) / 100;
}

/** Opções de ocupação para a tarifa da Channex: 1..capacidade, com acréscimo por hóspede acima do incluído. */
export function opcoesOcupacao(im: Pick<RegrasImovel, "hospedes_incluidos" | "max_guests" | "valor_hospede_extra">) {
  const cap = Math.max(1, im.max_guests ?? 2);
  const inc = incluidos(im);
  const extra = Number(im.valor_hospede_extra || 0);
  const out: { occupancy: number; is_primary: boolean; rate: number; derived_option?: { rate: [string, string][] } }[] = [];
  for (let occ = 1; occ <= cap; occ++) {
    if (occ === inc) out.push({ occupancy: occ, is_primary: true, rate: 0 });
    else if (occ < inc || extra <= 0) out.push({ occupancy: occ, is_primary: false, rate: 0, derived_option: { rate: [["increase_by_amount", "0.00"]] } });
    else out.push({ occupancy: occ, is_primary: false, rate: 0, derived_option: { rate: [["increase_by_amount", (extra * (occ - inc)).toFixed(2)]] } });
  }
  return out;
}

export type Validacao = { ok: true } | { ok: false; motivo: string };

/** Confere uma reserva direta contra as regras do imóvel. */
export function validarEstadia(
  im: RegrasImovel,
  checkIn: string,
  checkOut: string,
  hospedes: number | null,
  regras: RegraEstadia[],
  minDaData?: number | null,
): Validacao {
  let noites = 0;
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) noites++;
  if (noites <= 0) return { ok: false, motivo: "O check-out precisa ser depois do check-in." };
  const min = estadiaMinima(im, checkIn, regras, minDaData);
  if (noites < min) return { ok: false, motivo: `Estadia mínima de ${min} noite(s) para chegada nesse dia.` };
  if (im.max_noites && noites > im.max_noites) return { ok: false, motivo: `Estadia máxima de ${im.max_noites} noites.` };
  if (semEntrada(im, checkIn)) return { ok: false, motivo: `Não há check-in às ${DIAS_SEMANA[weekday(checkIn)]?.toLowerCase()}s neste imóvel.` };
  if (semSaida(im, checkOut)) return { ok: false, motivo: `Não há check-out às ${DIAS_SEMANA[weekday(checkOut)]?.toLowerCase()}s neste imóvel.` };
  if (hospedes && im.max_guests && hospedes > im.max_guests) return { ok: false, motivo: `Capacidade máxima de ${im.max_guests} hóspedes.` };
  return { ok: true };
}
