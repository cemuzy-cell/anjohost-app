// Server-only: imports reservations from iCal links and Guesty Open API and creates cleanings on check-out dates.
import { DEFAULT_CHECKLIST } from "@/modules/limpezas/lib/checklist";

type Checkout = {
  uid: string;
  date: string;
  time: string | null;
  source: "ical" | "guesty";
  checkIn?: string | null;
  checkInTime?: string | null;
  guestName?: string | null;
  guests?: number | null;
  status?: string | null;
};

const DAYS_AHEAD = 90;

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function parseICal(text: string): Checkout[] {
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out: Checkout[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT" && cur) {
      const summary = (cur["SUMMARY"] ?? "").toLowerCase();
      const end = cur["DTEND"];
      const blocked = /not available|blocked|bloque|indispon/.test(summary);
      if (end && !blocked) {
        const m = end.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
        if (m) {
          const st = (cur["DTSTART"] ?? "").match(/(\d{4})(\d{2})(\d{2})/);
          out.push({
            checkIn: st ? `${st[1]}-${st[2]}-${st[3]}` : null,
            guestName: cur["SUMMARY"] || null,
            uid: "ical:" + (cur["UID"] ?? `${m[1]}${m[2]}${m[3]}`),
            date: `${m[1]}-${m[2]}-${m[3]}`,
            time: m[4] ? `${m[4]}:${m[5]}` : null,
            source: "ical",
          });
        }
      }
      cur = null;
    } else if (cur) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const key = line.slice(0, idx).split(";")[0]!;
        cur[key] = line.slice(idx + 1);
      }
    }
  }
  return out;
}

function pick(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return (o["pt_BR"] ?? o["pt_PT"] ?? o["en_US"] ?? Object.values(o)[0] ?? null) as string | null;
  }
  return String(v);
}

const GUESTY = "https://open-api.guesty.com";
type Sb = Awaited<typeof import("@/modules/limpezas/integrations/supabase/client.server")>["supabaseAdmin"];
type GuestyCfg = { company_id: string; guesty_client_id: string | null; guesty_client_secret: string | null };

/** Guesty allows only 5 tokens per 24h, so tokens are cached in guesty_tokens (server-only table). */
async function guestyToken(sb: Sb, cfg: GuestyCfg): Promise<string> {
  if (!cfg.guesty_client_id || !cfg.guesty_client_secret) throw new Error("credenciais da Guesty não configuradas");
  const { data: cached } = await sb.from("guesty_tokens").select("access_token, expires_at").eq("company_id", cfg.company_id).maybeSingle();
  if (cached && new Date(cached.expires_at).getTime() > Date.now() + 5 * 60000) return cached.access_token;
  const res = await fetch(`${GUESTY}/oauth2/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "open-api",
      client_id: cfg.guesty_client_id,
      client_secret: cfg.guesty_client_secret,
    }),
  });
  if (!res.ok) throw new Error(`Guesty (login) respondeu ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  const expires_at = new Date(Date.now() + (j.expires_in ?? 86400) * 1000).toISOString();
  await sb.from("guesty_tokens").upsert({ company_id: cfg.company_id, access_token: j.access_token, expires_at });
  return j.access_token;
}

async function guestyGet(sb: Sb, cfg: GuestyCfg, path: string): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = await guestyToken(sb, cfg);
    const res = await fetch(`${GUESTY}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (res.status === 401) {
      await sb.from("guesty_tokens").delete().eq("company_id", cfg.company_id);
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(Number(res.headers.get("retry-after") ?? 2), 10);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`Guesty respondeu ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return (await res.json()) as Record<string, unknown>;
  }
  throw new Error("Guesty não respondeu (limite de acessos). Tente de novo em alguns minutos.");
}

const GUESTY_OK = /^(confirmed|reserved|checked_in|checked_out)$/i;

/** All active Guesty reservations of a company with check-out from 30 days ago to DAYS_AHEAD, grouped by listing. */
async function fetchGuesty(sb: Sb, cfg: GuestyCfg): Promise<Map<string, Checkout[]>> {
  const from = new Date(Date.now() - 30 * 86400000).toISOString();
  const to = new Date(Date.now() + DAYS_AHEAD * 86400000).toISOString();
  const filters = JSON.stringify([{ operator: "$between", field: "checkOut", from, to }]);
  const fields = "_id status listingId checkIn checkOut checkInDateLocalized checkOutDateLocalized plannedArrival plannedDeparture guestsCount guest.fullName";
  const out = new Map<string, Checkout[]>();
  for (let skip = 0; skip < 5000; skip += 100) {
    const page = await guestyGet(sb, cfg, `/v1/reservations?filters=${encodeURIComponent(filters)}&fields=${encodeURIComponent(fields)}&sort=_id&limit=100&skip=${skip}`);
    const results = (page["results"] ?? []) as Array<Record<string, unknown>>;
    for (const r of results) {
      if (!GUESTY_OK.test(String(r["status"] ?? ""))) continue;
      const date = String(r["checkOutDateLocalized"] ?? r["checkOut"] ?? "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const lid = String(r["listingId"] ?? "");
      const g = r["guest"] as Record<string, unknown> | undefined;
      const n = Number(r["guestsCount"]);
      const c: Checkout = {
        uid: "guesty:" + String(r["_id"]),
        date,
        time: r["plannedDeparture"] ? String(r["plannedDeparture"]).slice(0, 5) : null,
        source: "guesty",
        checkIn: String(r["checkInDateLocalized"] ?? r["checkIn"] ?? "").slice(0, 10) || null,
        checkInTime: r["plannedArrival"] ? String(r["plannedArrival"]).slice(0, 5) : null,
        guestName: g?.["fullName"] ? String(g["fullName"]) : null,
        guests: Number.isFinite(n) ? n : null,
        status: String(r["status"]),
      };
      out.set(lid, [...(out.get(lid) ?? []), c]);
    }
    if (results.length < 100) break;
  }
  return out;
}

/** Imports the company's listings from Guesty as apartments (matched by Guesty listing ID). */
export async function importGuestyListings(companyId: string) {
  const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
  const { data: cfg } = await supabaseAdmin.from("company_integrations").select("*").eq("company_id", companyId).maybeSingle();
  if (!cfg?.guesty_client_id || !cfg.guesty_client_secret) throw new Error("Credenciais da Guesty não configuradas para esta empresa.");
  const fields = "_id title nickname address bedrooms bathrooms active";
  const all: Array<Record<string, unknown>> = [];
  for (let skip = 0; skip < 3000; skip += 100) {
    const page = await guestyGet(supabaseAdmin, cfg, `/v1/listings?limit=100&skip=${skip}&fields=${encodeURIComponent(fields)}`);
    const arr = (page["results"] ?? []) as Array<Record<string, unknown>>;
    all.push(...arr);
    if (arr.length < 100) break;
  }
  const { data: existing } = await supabaseAdmin.from("apartments").select("id, name, guesty_listing_id").eq("company_id", companyId);
  const norm = (x: string | null | undefined) => (x ?? "").trim().toLowerCase();
  let created = 0, updated = 0;
  for (const l of all) {
    const gid = String(l["_id"] ?? "");
    if (!gid) continue;
    const addr = (l["address"] ?? {}) as Record<string, unknown>;
    const rooms = Number(l["bedrooms"] ?? 1);
    const baths = Number(l["bathrooms"] ?? 1) || 1;
    const size = rooms <= 0 ? "studio" : rooms >= 4 ? "4q" : (`${rooms}q` as "1q" | "2q" | "3q");
    const row = {
      company_id: companyId,
      guesty_listing_id: gid,
      name: pick(l["nickname"]) || pick(l["title"]) || gid,
      address: pick(addr["full"]) || [pick(addr["street"]), pick(addr["apartment"])].filter(Boolean).join(", ") || null,
      neighborhood: pick(addr["neighborhood"]) || pick(addr["city"]) || null,
      bedrooms: Number.isFinite(rooms) ? rooms : 1,
      bathrooms: Math.round(baths),
    };
    // Same Guesty ID, or an apartment already here (e.g. from Stays) with the same name and no Guesty ID yet.
    const ex =
      existing?.find((e) => e.guesty_listing_id === gid) ??
      existing?.find((e) => !e.guesty_listing_id && [norm(pick(l["nickname"])), norm(pick(l["title"]))].includes(norm(e.name)));
    if (ex) ex.guesty_listing_id = gid;
    if (ex) {
      await supabaseAdmin.from("apartments").update(row).eq("id", ex.id);
      updated++;
    } else {
      await supabaseAdmin.from("apartments").insert({ ...row, size });
      created++;
    }
  }
  return { total: all.length, created, updated };
}

export async function runSync(opts: { companyId?: string | null; apartmentIds?: string[] }) {
  const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
  let q = supabaseAdmin
    .from("apartments")
    .select("id, company_id, size, with_laundry, ical_url, guesty_listing_id")
    .or("ical_url.not.is.null,guesty_listing_id.not.is.null");
  if (opts.companyId) q = q.eq("company_id", opts.companyId);
  if (opts.apartmentIds) q = q.in("id", opts.apartmentIds);
  const { data: apts, error } = await q;
  if (error) throw error;

  const { data: settingsRow } = await supabaseAdmin.from("app_settings").select("checklist").eq("id", 1).maybeSingle();
  const template = (settingsRow?.checklist as string[] | undefined) ?? DEFAULT_CHECKLIST;
  const [{ data: integrations }, { data: prices }, { data: ownPrices }] = await Promise.all([
    supabaseAdmin.from("company_integrations").select("*"),
    supabaseAdmin.from("price_table").select("*").eq("cleaning_type", "Check-out"),
    supabaseAdmin.from("apartment_prices").select("apartment_id, price"),
  ]);

  const today = iso(new Date());
  const limit = iso(new Date(Date.now() + DAYS_AHEAD * 86400000));
  let created = 0;
  const errors: string[] = [];
  // One Guesty read per company (rate limits), shared by all its apartments.
  const guestyCache = new Map<string, Promise<Map<string, Checkout[]>>>();

  for (const a of apts ?? []) {
    const found: Checkout[] = [];
    const problems: string[] = [];
    if (a.ical_url) {
      try {
        const r = await fetch(a.ical_url);
        if (!r.ok) throw new Error(`link respondeu ${r.status}`);
        found.push(...parseICal(await r.text()));
      } catch (e) {
        problems.push("iCal: " + (e as Error).message);
      }
    }
    if (a.guesty_listing_id) {
      const cfg = integrations?.find((i) => i.company_id === a.company_id);
      if (!a.company_id || !cfg?.guesty_client_id || !cfg.guesty_client_secret) {
        problems.push("Guesty: credenciais da empresa não configuradas");
      } else {
        try {
          let byListing = guestyCache.get(a.company_id);
          if (!byListing) {
            byListing = fetchGuesty(supabaseAdmin, cfg);
            guestyCache.set(a.company_id, byListing);
          }
          found.push(...((await byListing).get(a.guesty_listing_id) ?? []));
        } catch (e) {
          problems.push("Guesty: " + (e as Error).message);
        }
      }
    }

    const resRows = found
      .filter((c) => c.checkIn && c.date >= iso(new Date(Date.now() - 30 * 86400000)))
      .map((c) => ({
        apartment_id: a.id,
        external_uid: c.uid,
        source: c.source,
        check_in: c.checkIn!,
        check_out: c.date,
        check_in_time: c.checkInTime ?? null,
        check_out_time: c.time,
        guest_name: c.guestName ?? null,
        guests: c.guests ?? null,
        status: c.status ?? null,
        updated_at: new Date().toISOString(),
      }));
    if (resRows.length) {
      const { error: e3 } = await supabaseAdmin.from("reservations").upsert(resRows, { onConflict: "apartment_id,external_uid" });
      if (e3) problems.push(e3.message);
    }
    const upcoming = found.filter((c) => c.date >= today && c.date <= limit);
    const price = prices?.find((p) => p.size === a.size);
    if (upcoming.length) {
      const rows = upcoming.map((c) => ({
        apartment_id: a.id,
        scheduled_date: c.date,
        scheduled_time: c.time ?? "11:00",
        cleaning_type: "Check-out",
        price: ownPrices?.find((p) => p.apartment_id === a.id)?.price ?? (a.with_laundry ? price?.price_laundry : price?.price) ?? 0,
        cleaner_pay: price?.cleaner_pay ?? 0,
        checklist: template.map((label) => ({ label, done: false })),
        external_uid: c.uid,
        source: c.source,
      }));
      const { data: ins, error: e2 } = await supabaseAdmin
        .from("cleanings")
        .upsert(rows, { onConflict: "apartment_id,external_uid", ignoreDuplicates: true })
        .select("id");
      if (e2) problems.push(e2.message);
      else created += ins?.length ?? 0;
    }
    await supabaseAdmin
      .from("apartments")
      .update({
        last_sync_at: new Date().toISOString(),
        last_sync_status: problems.length ? problems.join(" · ") : `OK · ${upcoming.length} check-outs`,
      })
      .eq("id", a.id);
    errors.push(...problems);
  }
  return { apartments: apts?.length ?? 0, created, errors };
}
