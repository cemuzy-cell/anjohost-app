import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

export const futureNightlyRates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ propertyId: z.string().uuid(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(input))
  .handler(async ({ data, context }) => {
    // RLS authorizes the apartment before any provider call.
    const { data: property, error } = await context.supabase.from("properties").select("pms_listing_id, canal_listing_id").eq("id", data.propertyId).maybeSingle();
    if (error || !property) throw new Error("Apartamento não disponível para sua conta.");
    const today = new Date().toISOString().slice(0, 10);
    const [year, month] = data.month.split("-").map(Number);
    if (!year || !month) throw new Error("Mês inválido.");
    const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const from = `${data.month}-01` < today ? today : `${data.month}-01`;
    if (to < from || Date.parse(from) > Date.now() + 730 * 86400000) throw new Error("Selecione um mês futuro nos próximos dois anos.");
    const { fetchFuturePmsRates } = await import("./pms.server");
    const { fetchPriceLabsRates } = await import("./nightly-rates.server");
    const ids = (property.pms_listing_id ?? "").split(",").map((id) => id.trim()).filter(Boolean);
    const [pms, priceLabs] = await Promise.all([
      (ids.length ? fetchFuturePmsRates(ids, from, to) : Promise.resolve({ days: [], notice: "Apartamento sem anúncio Pms vinculado." })).catch((error) => { console.error("Pms nightly rates", error); return { days: [], notice: "Não foi possível consultar a Pms. Tente novamente." }; }),
      fetchPriceLabsRates(property.canal_listing_id, from, to).catch((error) => { console.error("PriceLabs nightly rates", error); return { days: [], notice: "Não foi possível consultar a PriceLabs. Tente novamente." }; }),
    ]);
    return { pms, priceLabs, checkedAt: new Date().toISOString() };
  });