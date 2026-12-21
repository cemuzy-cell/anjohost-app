// Datas como texto "AAAA-MM-DD", sem fuso: o calendario e por noite, nao por horario.
import { locale, moeda } from "@/lib/i18n";
const DAY = 86_400_000;

export function toKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseKey(k: string): Date {
  const [y = 1970, m = 1, d = 1] = k.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Hoje no horario de Brasilia (vale no navegador e no servidor). */
export function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function addDays(k: string, n: number): string {
  return toKey(new Date(parseKey(k).getTime() + n * DAY));
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / DAY);
}

export function range(start: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(start, i));
}

/** 0 = domingo ... 6 = sabado */
export function weekday(k: string): number {
  return parseKey(k).getUTCDay();
}

export const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];

export function dayNumber(k: string): number {
  return parseKey(k).getUTCDate();
}

export function shortDate(k: string): string {
  const d = parseKey(k);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function monthTitle(k: string): string {
  const d = parseKey(k);
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function isFirstOfMonth(k: string): boolean {
  return dayNumber(k) === 1;
}

export const brl = (v: number | null | undefined, digits = 0) =>
  v == null
    ? "—"
    : Number(v).toLocaleString(locale(), { style: "currency", currency: moeda(), maximumFractionDigits: digits });
