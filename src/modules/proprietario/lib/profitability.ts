import type { monthSummary } from "./finance";

type Summary = ReturnType<typeof monthSummary>;

/** Monthly profitability of an apartment for its owner, built only from finance.ts monthSummary
 *  (same numbers as the KPI cards, annual view and PDF). */
export function profitability(s: Summary, saleValue: number, rent: number, prev?: Summary | null) {
  const costs = s.fixed + s.variable + s.exceptional;
  const payout = s.gross - s.adminFee;
  const yieldMonth = saleValue > 0 ? s.net / saleValue : null;
  return {
    gross: s.gross,
    adminFee: s.adminFee,
    payout,
    fixed: s.fixed,
    variable: s.variable,
    exceptional: s.exceptional,
    costs,
    net: s.net,
    /** Share of revenue that stays with the owner after commission and costs. */
    margin: s.gross > 0 ? s.net / s.gross : null,
    /** Net result ÷ estimated sale value of the apartment. */
    yieldMonth,
    /** Monthly yield × 12, to compare with yearly investments. */
    yieldYear: yieldMonth == null ? null : yieldMonth * 12,
    vsRent: rent > 0 ? s.net - rent : null,
    vsRentPct: rent > 0 ? (s.net - rent) / rent : null,
    vsPrev: prev ? s.net - prev.net : null,
  };
}
export type Profitability = ReturnType<typeof profitability>;
