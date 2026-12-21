// Copied verbatim from AnjoHost Investor Hub (src/lib/finance.ts) — keep in sync so values match the owner panel.
import { locale, moeda } from "@/lib/i18n";
export type Reservation = {
  id: string; property_id: string; guest_name: string | null; check_in: string; check_out: string;
  total_value: number; override_value: number | null; override_note: string | null; status: string | null; canal_id: string | null; channel?: string | null;
  base_value?: number | null; cleaning_fee?: number | null; channel_fee?: number | null;
};

export type Competence = "checkin" | "checkout" | "prorata";
export function competenceOf(r: Reservation): Competence {
  const c = (r.channel ?? "").toLowerCase();
  if (/booking|decolar|expedia|hoteis|hotels|vrbo/.test(c)) return "checkout";
  return "checkin";
}
export const competenceLabel = { checkin: "mês do check-in", checkout: "mês do check-out", prorata: "proporcional às noites" } as const;
export const channelLabel = (r: Reservation) => r.channel || (r.canal_id ? "Sincronize novamente" : "Manual");
export type Cost = { id: string; property_id: string; month: string; kind: string; category: string; amount: number; created_by?: string | null };

export const brl = (n: number) => n.toLocaleString(locale(), { style: "currency", currency: moeda() });
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
const toDate = (s: string) => { const [y = 0, m = 1, d = 1] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
const DAY = 86400000;

/** Platform payout: what the guest paid minus the channel fee. */
export const payoutOf = (r: Reservation) => Math.max(0, Number(r.total_value) - Number(r.channel_fee ?? 0)) || 0;

/** The cleaning fee is not charged when it is larger than the reservation payout (deducting it would leave nothing or a negative base). */
export function cleaningWaived(r: Reservation) {
  if (r.override_value != null || r.cleaning_fee == null) return false;
  const cleaning = Number(r.cleaning_fee) || 0;
  return cleaning > 0 && cleaning > payoutOf(r) && Number(r.base_value ?? 0) <= 0;
}

/** Calculation base. When the cleaning fee is not retained (retainCleaning=false), the base is the platform payout: total − channel fee (cleaning stays in).
 *  When the cleaning fee is larger than the payout it is not charged, and the base is the payout. */
export function effectiveValue(r: Reservation, retainCleaning = true) {
  if (r.override_value != null) return Number(r.override_value) || 0;
  if (!retainCleaning || cleaningWaived(r)) return payoutOf(r);
  return Number(r.base_value ?? r.total_value) || 0;
}

/** Base for a new reservation: payout − cleaning, or the full payout when the cleaning fee exceeds it. */
export const baseFor = (total: number, cleaning: number, channelFee: number) => {
  const payout = Math.max(0, total - channelFee);
  return Math.round((cleaning > payout ? payout : payout - cleaning) * 100) / 100;
};

export function monthSummary(month: Date, reservations: Reservation[], costs: Cost[], adminPct: number, retainCleaning = true) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const days = Math.round((end.getTime() - start.getTime()) / DAY);
  let gross = 0, booked = 0;
  for (const r of reservations) {
    if (r.status === "canceled") continue;
    const ci = toDate(r.check_in), co = toDate(r.check_out);
    const total = Math.max(1, Math.round((co.getTime() - ci.getTime()) / DAY));
    const ov = Math.round((Math.min(co.getTime(), end.getTime()) - Math.max(ci.getTime(), start.getTime())) / DAY);
    if (ov > 0) booked += ov;
    const comp = competenceOf(r);
    if (comp === "prorata") { if (ov > 0) gross += (effectiveValue(r, retainCleaning) * ov) / total; continue; }
    const ref = comp === "checkin" ? ci : co;
    if (ref >= start && ref < end) gross += effectiveValue(r, retainCleaning);
  }
  const mk = monthKey(start);
  const mc = costs.filter((c) => c.month.slice(0, 10) === mk);
  const fixed = mc.filter((c) => c.kind === "fixed").reduce((s, c) => s + Number(c.amount), 0);
  const variable = mc.filter((c) => c.kind === "variable").reduce((s, c) => s + Number(c.amount), 0);
  const exceptional = mc.filter((c) => c.kind === "exceptional").reduce((s, c) => s + Number(c.amount), 0);
  const adminFee = (gross * adminPct) / 100;
  const net = gross - adminFee - fixed - variable - exceptional;
  return {
    days, booked, occupancy: booked / days, gross, adminFee, fixed, variable, exceptional, net,
    emptyNightCost: fixed / days,
    variablePerNight: variable / days,
    occupiedNightCost: (fixed + variable) / days,
    adr: booked ? gross / booked : 0,
  };
}

export function occupiedDays(month: Date, reservations: Reservation[]) {
  const map = new Map<number, { r: Reservation; start: boolean }>();
  const y = month.getFullYear(), m = month.getMonth();
  for (const r of reservations) {
    if (r.status === "canceled") continue;
    const ci = toDate(r.check_in), co = toDate(r.check_out);
    for (let t = ci.getTime(); t < co.getTime(); t += DAY) {
      const d = new Date(t);
      if (d.getFullYear() === y && d.getMonth() === m) map.set(d.getDate(), { r, start: t === ci.getTime() || d.getDate() === 1 });
    }
  }
  return map;
}

/** Month keys (YYYY-MM-01) for every month of the year of `mk`. */
export const yearMonthKeys = (mk: string) => Array.from({ length: 12 }, (_, i) => `${mk.slice(0, 4)}-${String(i + 1).padStart(2, "0")}-01`);
