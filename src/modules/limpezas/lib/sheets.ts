// Pure helpers for the billing spreadsheet sync (no server imports, safe to test).

export type Extras = {
  repasse?: number;
  enxoval_extra?: number;
  enxoval_sem_cobranca?: number;
  lavanderia?: number;
  avarias?: number;
};

export const EXTRA_LABEL: Record<keyof Extras, string> = {
  repasse: "Repasse",
  enxoval_extra: "Enxoval extra",
  enxoval_sem_cobranca: "Enxoval sem cobrança",
  lavanderia: "Lavanderia",
  avarias: "Avarias",
};

export const LINEN_TYPE = "Entrega de enxoval";
export const REPASSE_TYPE = "Repasse";

const MONTHS = ["JANEIRO", "FEVEREIRO", "MARCO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

export const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

/** "FATURAMENTO OUTUBRO-2026" → "2026-10". */
export function monthFromTitle(title: string): string | null {
  const t = norm(title);
  for (let i = 0; i < 12; i++) {
    const m = t.match(new RegExp(`${MONTHS[i]}\\D*(\\d{4})`));
    if (m) return `${m[1]}-${String(i + 1).padStart(2, "0")}`;
  }
  return null;
}

const EPOCH = Date.UTC(1899, 11, 30);

/** Spreadsheet date (serial number or dd/mm/yyyy text) → yyyy-mm-dd. */
export function toIsoDate(v: unknown): string | null {
  if (typeof v === "number" && v > 30000 && v < 80000) {
    return new Date(EPOCH + Math.round(v) * 86400000).toISOString().slice(0, 10);
  }
  if (typeof v === "string") {
    const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  }
  return null;
}

export const toSerial = (iso: string) => Math.round((Date.parse(iso + "T00:00:00Z") - EPOCH) / 86400000);

/** Cell → number; null when the cell is empty. "R$ 1.234,50" → 1234.5 */
export function money(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[^\d,.-]/g, "");
  if (!s || s === "-") return null;
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export type SheetLine = { date: string; unit: string; type: string; price: number; extras: Extras };

/** One spreadsheet row (columns A–H) → what the cleaning in the app looks like. */
export function lineFromRow(r: unknown[]): SheetLine | null {
  const date = toIsoDate(r[0]);
  const unit = String(r[1] ?? "").trim();
  if (!date || !unit) return null;
  const limpeza = money(r[2]) ?? 0;
  const repasse = money(r[3]);
  const extras: Extras = {};
  const set = (k: keyof Extras, v: number | null) => {
    if (v != null) extras[k] = v;
  };
  set("enxoval_extra", money(r[4]));
  set("enxoval_sem_cobranca", money(r[5]));
  set("lavanderia", money(r[6]));
  set("avarias", money(r[7]));
  if (limpeza > 0) {
    set("repasse", repasse);
    return { date, unit, type: "Check-out", price: limpeza, extras };
  }
  if (repasse && repasse > 0) return { date, unit, type: REPASSE_TYPE, price: repasse, extras };
  return { date, unit, type: LINEN_TYPE, price: 0, extras };
}

/** Cleaning in the app → spreadsheet row values A–H (I keeps the subtotal formula). */
export function rowFromLine(l: SheetLine): (number | string)[] {
  const e = l.extras ?? {};
  const v = (n: number | undefined) => (n == null ? "" : n);
  const isRepasse = l.type.toLowerCase().startsWith("repasse");
  const isLinen = l.type === LINEN_TYPE;
  const limpeza = isRepasse || isLinen ? 0 : l.price;
  const repasse = isRepasse ? l.price : e.repasse;
  return [toSerial(l.date), l.unit, limpeza, v(repasse), v(e.enxoval_extra), v(e.enxoval_sem_cobranca), v(e.lavanderia), v(e.avarias)];
}

/** Stable key per row: same date + same unit get 0, 1, 2… in sheet order. */
export function assignKeys<T extends { date: string; unit: string }>(rows: T[]): (T & { key: string })[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const g = `${r.date}|${norm(r.unit)}`;
    const n = seen.get(g) ?? 0;
    seen.set(g, n + 1);
    return { ...r, key: `sheet:${r.date}:${n}` };
  });
}

/** Most common cleaning price per unit — becomes the apartment's own price. */
export function usualPrice(lines: SheetLine[]): number | null {
  const count = new Map<number, number>();
  for (const l of lines) if (l.type === "Check-out" && l.price > 0) count.set(l.price, (count.get(l.price) ?? 0) + 1);
  let best: number | null = null;
  let bestN = 0;
  for (const [p, n] of count) if (n > bestN) [best, bestN] = [p, n];
  return best;
}
