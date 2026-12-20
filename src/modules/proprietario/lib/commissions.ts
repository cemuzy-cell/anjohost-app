import { competenceOf, effectiveValue, type Reservation } from "./finance";

export type CommissionProp = { id: string; name: string; admin_fee_pct: number; retain_cleaning_fee: boolean };
export type CommissionRes = { r: Reservation; value: number; commission: number };
export type CommissionRow = {
  property: CommissionProp; reservations: CommissionRes[];
  gross: number; commission: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Competence month (YYYY-MM) of a reservation: check-out for Booking/Expedia/Decolar/Hoteis/Vrbo, check-in otherwise. */
export const competenceKey = (r: Reservation) => (competenceOf(r) === "checkout" ? r.check_out : r.check_in).slice(0, 7);

/** Anjohost commissions for a competence month (YYYY-MM), per apartment, using each apartment's own rules
 *  (same base and percentage as the owner's panel). Only the administration commission is counted. */
export function commissionsForMonth(month: string, props: CommissionProp[], reservations: Reservation[]): CommissionRow[] {
  const byProp = new Map<string, Reservation[]>();
  for (const r of reservations) {
    if (r.status === "canceled" || competenceKey(r) !== month) continue;
    byProp.set(r.property_id, [...(byProp.get(r.property_id) ?? []), r]);
  }
  const rows: CommissionRow[] = [];
  for (const p of props) {
    const list = byProp.get(p.id);
    if (!list?.length) continue;
    const pct = Number(p.admin_fee_pct) || 0;
    const items = list
      .map((r) => {
        const value = effectiveValue(r, p.retain_cleaning_fee);
        return { r, value, commission: r2((value * pct) / 100) };
      })
      .filter((x) => x.value > 0.005)
      .sort((a, b) => a.r.check_in.localeCompare(b.r.check_in));
    if (!items.length) continue;
    const gross = r2(items.reduce((s, x) => s + x.value, 0));
    const commission = r2((gross * pct) / 100);
    rows.push({ property: p, reservations: items, gross, commission });
  }
  return rows.sort((a, b) => a.property.name.localeCompare(b.property.name, "pt-BR"));
}
