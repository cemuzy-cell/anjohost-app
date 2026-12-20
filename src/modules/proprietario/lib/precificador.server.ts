// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Refreshes market occupancy (per property neighborhood + Rio average) from PriceLabs. Server-only. */
export async function refreshPrecificador(force = false): Promise<{ updated: number }> {
  const key = process.env["PRICELABS_API_KEY"];
  if (!key) throw new Error("Chave da PriceLabs não configurada");
  const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
  const db = supabaseAdmin as Any;

  if (!force) {
    const { data: last } = await db.from("market_occupancy").select("updated_at").eq("scope", "city").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (last && Date.now() - new Date(last.updated_at).getTime() < 12 * 3600_000) return { updated: 0 };
  }

  const { data: props } = await db.from("properties").select("id, canal_listing_id").not("canal_listing_id", "is", null);
  const lr = await fetch("https://api.pricelabs.co/v1/listings", { headers: { "X-API-Key": key } });
  if (!lr.ok) throw new Error(`PriceLabs [${lr.status}]: ${(await lr.text()).slice(0, 200)}`);
  const listings: Any[] = (await lr.json()).listings ?? [];
  const bedrooms = new Map(listings.map((l) => [String(l.id), Number(l.no_of_bedrooms ?? 1)]));

  const city = new Map<string, { s: number; n: number; ly: number; nly: number }>();
  let updated = 0;
  for (const p of props ?? []) {
    if (!bedrooms.has(p.canal_listing_id)) continue;
    const r = await fetch(`https://integracao-externa-desativada.invalid/neighborhood_data?listing_id=${encodeURIComponent(p.canal_listing_id)}`, { headers: { "X-API-Key": key } });
    if (!r.ok) continue;
    const occ = (await r.json())?.data?.["Future Occ/New/Canc"];
    const cats = occ?.Category ?? {};
    const b = bedrooms.get(p.canal_listing_id)!;
    const cat = cats[String(b)] ?? cats[String(Math.min(b, 2))] ?? cats["1"] ?? Object.values(cats)[0];
    if (!cat) continue;
    const labels: string[] = occ.Labels ?? [];
    const iO = labels.indexOf("Occupancy"), iLY = labels.indexOf("Occupancy_LY"), iL2Y = labels.indexOf("Occupancy_L2Y");
    const dates: string[] = cat.X_values ?? [];
    const o: number[] = cat.Y_values?.[iO]?.[0] ?? [];
    const ly: number[] = cat.Y_values?.[iLY]?.[0] ?? [];
    const l2y: number[] = iL2Y >= 0 ? cat.Y_values?.[iL2Y]?.[0] ?? [] : [];
    const now = new Date().toISOString();
    const rows = dates.map((d, i) => ({ scope: `prop:${p.id}`, date: d, occupancy: o[i] ?? null, occupancy_ly: ly[i] ?? null, updated_at: now }));
    // Past days (before PriceLabs' forward window): reconstruct from last-year / 2-years-ago series.
    const first = dates[0];
    const past = new Map<string, number>();
    const shift = (d: string, y: number) => `${Number(d.slice(0, 4)) - y}${d.slice(4)}`;
    dates.forEach((d, i) => {
      for (const [y, arr] of [[1, ly], [2, l2y]] as const) {
        const pd = shift(d, y);
        if (pd.endsWith("02-29") || !first || pd >= first || past.has(pd) || arr[i] == null) continue;
        past.set(pd, arr[i]);
      }
    });
    const pastRows = [...past.entries()].map(([date, v]) => ({ scope: `prop:${p.id}`, date, occupancy: v, occupancy_ly: null, updated_at: now }));
    for (const row of [...rows, ...pastRows]) {
      const c = city.get(row.date) ?? { s: 0, n: 0, ly: 0, nly: 0 };
      if (row.occupancy != null) { c.s += row.occupancy; c.n++; }
      if (row.occupancy_ly != null) { c.ly += row.occupancy_ly; c.nly++; }
      city.set(row.date, c);
    }
    for (let i = 0; i < rows.length; i += 500) await db.from("market_occupancy").upsert(rows.slice(i, i + 500), { onConflict: "scope,date" });
    for (let i = 0; i < pastRows.length; i += 500) await db.from("market_occupancy").upsert(pastRows.slice(i, i + 500), { onConflict: "scope,date", ignoreDuplicates: true });
    updated++;
  }
  const cityRows = [...city.entries()].map(([date, c]) => ({
    scope: "city", date, occupancy: c.n ? c.s / c.n : null, occupancy_ly: c.nly ? c.ly / c.nly : null, updated_at: new Date().toISOString(),
  }));
  const today = new Date().toISOString().slice(0, 10);
  const fut = cityRows.filter((r) => r.date >= today), old = cityRows.filter((r) => r.date < today);
  for (let i = 0; i < fut.length; i += 500) await db.from("market_occupancy").upsert(fut.slice(i, i + 500), { onConflict: "scope,date" });
  for (let i = 0; i < old.length; i += 500) await db.from("market_occupancy").upsert(old.slice(i, i + 500), { onConflict: "scope,date", ignoreDuplicates: true });
  return { updated };
}
