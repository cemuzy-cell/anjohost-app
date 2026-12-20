export async function fetchPriceLabsRates(id: string | null, from: string, to: string) {
  const key = process.env["PRICELABS_API_KEY"];
  if (!key || !id) return { days: [] as { date: string; price: number; currency: string }[], notice: "PriceLabs sem vínculo disponível para este apartamento." };
  const res = await fetch("https://api.pricelabs.co/v1/listing_prices", {
    method: "POST", headers: { "X-API-Key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ listings: [{ id, pms: "stays", dateFrom: from, dateTo: to }] }),
  });
  if (!res.ok) throw new Error(`PriceLabs pricing status ${res.status}`);
  const payload = await res.json() as { error_status?: string; data?: { date: string; price: number }[]; currency?: string }[];
  const result = payload[0];
  if (result?.error_status) return { days: [], notice: result.error_status === "LISTING_SUBSCRIPTION_INACTIVE" ? "PriceLabs: a assinatura deste anúncio está inativa para consulta de diárias." : "PriceLabs: preços indisponíveis para este anúncio." };
  // Only accept documented price/date entries; no conversion or guessed fallback.
  const days = Array.isArray(result?.data) ? result.data.filter((d) => typeof d.date === "string" && d.date >= from && d.date <= to && typeof d.price === "number" && Number.isFinite(d.price)).map((d) => ({ date: d.date, price: d.price, currency: result?.currency ?? "BRL" })) : [];
  return { days, notice: days.length ? null : "PriceLabs não retornou diárias para este período." };
}