export type Markup = { amount?: unknown; units?: string; applyOn?: string[] };
export function nightlyRate(price: unknown, markup: Markup | undefined): number | null {
  if (price == null || price === "" || !markup) return null;
  const base = Number(price), amount = Number(markup.amount);
  if (!Number.isFinite(base) || base < 0 || !Number.isFinite(amount)) return null;
  if (markup.units !== "PERCENTAGE" && markup.units !== "FIXED") return null;
  const value = markup.units === "PERCENTAGE" ? base * (1 + amount / 100) : base + amount;
  return value < 0 ? null : Math.round(value * 100) / 100;
}

export function effectiveMarkups(listing: { useAccountMarkups?: boolean; markups?: Record<string, Markup> }, account: Record<string, Markup>) {
  return listing.useAccountMarkups === true ? account : listing.markups ?? {};
}