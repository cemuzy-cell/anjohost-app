// Read-only external API helpers. Callers authenticate with the ANJOHOST_API_KEY shared secret.
import { supabaseAdmin } from "@/modules/proprietario/integrations/supabase/client.server";
import { monthSummary, type Cost, type Reservation } from "./finance";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const enc = new TextEncoder();
async function sameSecret(a: string, b: string) {
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

/** Returns an error Response when the request does not carry the API key, otherwise null. */
export async function checkApiKey(request: Request): Promise<Response | null> {
  const expected = process.env["ANJOHOST_API_KEY"];
  if (!expected) return Response.json({ error: "API key not configured" }, { status: 503 });
  const auth = request.headers.get("authorization") ?? "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7).trim() : (request.headers.get("x-api-key") ?? "").trim();
  if (!given || !(await sameSecret(given, expected))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return null;
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, X-Api-Key, Content-Type",
};
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: corsHeaders });

const r2 = (n: number) => Math.round(n * 100) / 100;

async function all<T>(build: (from: number, to: number) => Any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function loadOwners() {
  const [links, profiles, legacy] = await Promise.all([
    all<Any>((a, b) => supabaseAdmin.from("property_owners").select("property_id, user_id").range(a, b)),
    all<Any>((a, b) => supabaseAdmin.from("profiles").select("id, full_name, email").range(a, b)),
    all<Any>((a, b) => supabaseAdmin.from("properties").select("id, owner_id").not("owner_id", "is", null).range(a, b)),
  ]);
  const prof = new Map(profiles.map((p) => [p.id, p]));
  const ids = new Map<string, Set<string>>();
  for (const x of legacy) ids.set(x.id, new Set([x.owner_id]));
  for (const l of links) ids.set(l.property_id, (ids.get(l.property_id) ?? new Set()).add(l.user_id));
  const byProp = new Map<string, { id: string; name: string | null; email: string | null }[]>();
  for (const [pid, set] of ids) {
    byProp.set(pid, [...set].map((id) => ({ id, name: prof.get(id)?.full_name ?? null, email: prof.get(id)?.email ?? null })));
  }
  return byProp;
}

export async function listProperties() {
  const [props, owners, idx] = await Promise.all([
    all<Any>((a, b) => supabaseAdmin.from("properties").select("*").order("name").range(a, b)),
    loadOwners(),
    all<Any>((a, b) => supabaseAdmin.from("region_m2_index").select("neighborhood, month, price_m2, source").order("month", { ascending: false }).range(a, b)),
  ]);
  return props.map((p) => {
    const last = idx.find((i) => i.neighborhood === p.neighborhood);
    return {
      id: p.id, name: p.name, neighborhood: p.neighborhood, city: p.city, area_m2: Number(p.area_m2),
      admin_fee_pct: Number(p.admin_fee_pct), retain_cleaning_fee: p.retain_cleaning_fee, contract_start: p.contract_start,
      traditional_rent: Number(p.traditional_rent), rating: p.rating, reviews_count: p.reviews_count,
      airbnb_url: p.airbnb_url, canal_url: p.canal_url, photo_url: p.photo_url,
      sale_value: r2(last ? Number(last.price_m2) * Number(p.area_m2) : Number(p.sale_value_base)),
      sale_value_source: last ? { price_m2: Number(last.price_m2), month: last.month, source: last.source ?? "FipeZap" } : "contract_base",
      owners: owners.get(p.id) ?? [],
    };
  });
}

/** Monthly results per apartment, computed exactly like the owner panel (finance.ts monthSummary). */
export async function monthResults(month: string, propertyId?: string | null) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const start = `${month}-01`;
  const endD = new Date(Date.UTC(y, m, 1));
  const end = endD.toISOString().slice(0, 10);
  let pq = supabaseAdmin.from("properties").select("id, name, admin_fee_pct, retain_cleaning_fee, traditional_rent").order("name");
  if (propertyId) pq = pq.eq("id", propertyId);
  const props = (await pq).data ?? [];
  const ids = props.map((p) => p.id);
  if (!ids.length) return [];
  const res = await all<Reservation>((a, b) => {
    let q = supabaseAdmin.from("reservations").select("*").lt("check_in", end).gte("check_out", start);
    if (propertyId) q = q.eq("property_id", propertyId);
    return q.order("id").range(a, b);
  });
  const costs = await all<Cost>((a, b) => {
    let q = supabaseAdmin.from("property_costs").select("*").eq("month", start);
    if (propertyId) q = q.eq("property_id", propertyId);
    return q.order("id").range(a, b);
  });
  const owners = await loadOwners();
  const at = new Date(y, m - 1, 1);
  return props.map((p) => {
    const s = monthSummary(at, res.filter((r) => r.property_id === p.id), costs.filter((c) => c.property_id === p.id), Number(p.admin_fee_pct), p.retain_cleaning_fee);
    return {
      property_id: p.id, property_name: p.name, owners: owners.get(p.id) ?? [], month,
      revenue: r2(s.gross), admin_fee_pct: Number(p.admin_fee_pct), admin_fee: r2(s.adminFee), anjohost_payout: r2(s.gross - s.adminFee),
      fixed_costs: r2(s.fixed), variable_costs: r2(s.variable), exceptional_costs: r2(s.exceptional), net_result: r2(s.net),
      booked_nights: s.booked, days: s.days, occupancy: r2(s.occupancy * 100) / 100, adr: r2(s.adr),
      empty_night_cost: r2(s.emptyNightCost), occupied_night_cost: r2(s.occupiedNightCost),
      traditional_rent: Number(p.traditional_rent),
    };
  });
}

export async function occupancy(from: string, to: string, propertyId?: string | null) {
  const scopes = propertyId ? [`prop:${propertyId}`, "city"] : null;
  const rows = await all<Any>((a, b) => {
    let q = supabaseAdmin.from("market_occupancy").select("scope, date, occupancy, occupancy_ly").gte("date", from).lte("date", to);
    if (scopes) q = q.in("scope", scopes);
    return q.order("scope").order("date").range(a, b);
  });
  return rows.map((r) => ({
    scope: r.scope === "city" ? "rio_de_janeiro" : "property_region",
    property_id: r.scope.startsWith("prop:") ? r.scope.slice(5) : null,
    date: r.date, occupancy: r.occupancy, occupancy_last_year: r.occupancy_ly,
  }));
}
