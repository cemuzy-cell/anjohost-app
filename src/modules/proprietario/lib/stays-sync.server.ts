// eslint-disable-next-line @typescript-eslint/no-explicit-any
type StaysRes = any;

/** Pulls reservations from Stays for every linked property and upserts them. Server-only. */
export async function runStaysSync(from: string, to: string): Promise<{ count: number }> {
  const domain = process.env["STAYS_DOMAIN"];
  const id = process.env["STAYS_CLIENT_ID"];
  const secret = process.env["STAYS_CLIENT_SECRET"];
  if (!domain || !id || !secret) throw new Error("Credenciais da Stays não configuradas");
  const base = `https://${domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}/external/v1`;
  const auth = "Basic " + btoa(`${id}:${secret}`);
  const get = async (path: string) => {
    const res = await fetch(base + path, { headers: { Authorization: auth, Accept: "application/json" } });
    if (!res.ok) throw new Error(`Stays [${res.status}]: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  };

  const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
  const { data: props } = await supabaseAdmin.from("properties").select("id, stays_listing_id").not("stays_listing_id", "is", null);
  const clientCache = new Map<string, string>();
  let count = 0;

  for (const p of props ?? []) {
    if (!p.stays_listing_id) continue;
    const list: StaysRes[] = [];
    for (let skip = 0; skip < 5000; skip += 100) {
      const page: StaysRes = await get(
        `/booking/reservations?from=${from}&to=${to}&dateType=included&listingId=${encodeURIComponent(p.stays_listing_id)}&limit=100&skip=${skip}`,
      );
      if (!Array.isArray(page) || page.length === 0) break;
      list.push(...page);
      if (page.length < 100) break;
    }
    for (const r of list) {
      let guest: string | null = r.guestsDetails?.list?.[0]?.name ?? r.guest?.name ?? null;
      if (!guest && r._idclient) {
        if (!clientCache.has(r._idclient)) {
          try {
            const c = await get(`/booking/clients/${r._idclient}`);
            clientCache.set(r._idclient, c?.name ?? [c?.fName, c?.lName].filter(Boolean).join(" "));
          } catch { clientCache.set(r._idclient, ""); }
        }
        guest = clientCache.get(r._idclient) || null;
      }
      const total = Number(r.price?._f_total ?? r.price?.hostingDetails?._f_total ?? r.price?._f_expected ?? 0);
      const fees: StaysRes[] = [...(r.price?.hostingDetails?.fees ?? []), ...(r.price?.extrasDetails?.fees ?? [])];
      const cleaning = fees.filter((f) => /limpeza|clean/i.test(String(f.name ?? ""))).reduce((a, f) => a + Number(f._f_val ?? 0), 0);
      const nightPrice = Number(r.price?.hostingDetails?._f_nightPrice ?? r.price?._f_expected ?? total - cleaning);
      const com = r.partner?.commission;
      const comVal = com?._mcval ? Number(Object.values(com._mcval)[0] ?? 0) : 0;
      const channelFee = com?.type === "percentage" && com?.value ? (nightPrice * Number(com.value)) / 100 : comVal;
      const baseVal = Math.max(0, nightPrice - channelFee);
      const { error } = await supabaseAdmin.from("reservations").upsert(
        {
          property_id: p.id,
          stays_id: String(r._id ?? r.id),
          guest_name: guest,
          check_in: String(r.checkInDate).slice(0, 10),
          check_out: String(r.checkOutDate).slice(0, 10),
          total_value: total,
          cleaning_fee: cleaning,
          channel_fee: channelFee,
          base_value: baseVal,
          channel: r.partner?.name ? String(r.partner.name) : "Direto (Stays)",
          status: r.type === "canceled" ? "canceled" : (r.type ?? "booked"),
          synced_at: new Date().toISOString(),
        },
        { onConflict: "stays_id" },
      );
      if (error) throw new Error(error.message);
      count++;
    }
  }
  return { count };
}
