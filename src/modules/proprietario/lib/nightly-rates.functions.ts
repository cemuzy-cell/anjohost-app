import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

export const futureNightlyRates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ propertyId: z.string().uuid(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(input))
  .handler(async ({ data, context }) => {
    // RLS authorizes the apartment before any provider call.
    const { data: property, error } = await context.supabase.from("properties").select("guesty_listing_id, stays_listing_id").eq("id", data.propertyId).maybeSingle();
    if (error || !property) throw new Error("Apartamento não disponível para sua conta.");
    const today = new Date().toISOString().slice(0, 10);
    const [year, month] = data.month.split("-").map(Number);
    if (!year || !month) throw new Error("Mês inválido.");
    const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const from = `${data.month}-01` < today ? today : `${data.month}-01`;
    if (to < from || Date.parse(from) > Date.now() + 730 * 86400000) throw new Error("Selecione um mês futuro nos próximos dois anos.");
    const { fetchFutureGuestyRates } = await import("./guesty.server");
    const { fetchPriceLabsRates } = await import("./nightly-rates.server");
    const ids = (property.guesty_listing_id ?? "").split(",").map((id) => id.trim()).filter(Boolean);
    const [guesty, priceLabs] = await Promise.all([
      (ids.length ? fetchFutureGuestyRates(ids, from, to) : Promise.resolve({ days: [], notice: "Apartamento sem anúncio Guesty vinculado." })).catch((error) => { console.error("Guesty nightly rates", error); return { days: [], notice: "Não foi possível consultar a Guesty. Tente novamente." }; }),
      fetchPriceLabsRates(property.stays_listing_id, from, to).catch((error) => { console.error("PriceLabs nightly rates", error); return { days: [], notice: "Não foi possível consultar a PriceLabs. Tente novamente." }; }),
    ]);
    return { guesty, priceLabs, checkedAt: new Date().toISOString() };
  });