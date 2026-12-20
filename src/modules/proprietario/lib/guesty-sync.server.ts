// Server-only automatic Guesty sync: links/creates apartments from Guesty listings, refreshes photos, and completes reservations.
// Guesty only completes the hub — Stays rows and master-imported rows are never changed here (see autoActions in guesty-check.ts).
import { fetchGuestyListingsFull, fetchGuestyReservations } from "./guesty.server";
import { autoActions, compare, guestyGross, newPropertyName, planListings, splitIds, type GuestySyncInfo, type HubRes } from "./guesty-check";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const DAY = 86400000;
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
export const GUESTY_PAST_DAYS = 90;
export const GUESTY_FUTURE_DAYS = 400;
const HUB_COLS = "id, property_id, guest_name, check_in, check_out, total_value, override_value, override_note, base_value, channel_fee, cleaning_fee, channel, status, stays_id, guesty_id";

export type GuestySyncResult = GuestySyncInfo;

export async function runGuestySync(opts: { full?: boolean } = {}): Promise<GuestySyncResult> {
  const db = (await import("@/modules/proprietario/integrations/supabase/client.server")).supabaseAdmin as Any;
  const startedAt = new Date().toISOString();
  const { data: state } = await db.from("sync_state").select("cursor_at").eq("name", "guesty").maybeSingle();
  const full = !!opts.full || !state?.cursor_at;
  try {
    const res = await syncOnce(db, full, full ? undefined : new Date(Date.parse(state.cursor_at) - 10 * 60000).toISOString());
    await db.from("sync_state").upsert({ name: "guesty", cursor_at: startedAt, last_run_at: new Date().toISOString(), last_ok: true, info: res, updated_at: new Date().toISOString() });
    return res;
  } catch (e) {
    await db.from("sync_state").upsert({ name: "guesty", cursor_at: state?.cursor_at ?? null, last_run_at: new Date().toISOString(), last_ok: false, info: { error: (e as Error).message }, updated_at: new Date().toISOString() });
    throw e;
  }
}

async function syncOnce(db: Any, full: boolean, updatedSince?: string): Promise<GuestySyncResult> {
  const out: GuestySyncResult = { full, linked: 0, created: [], photos: 0, manualListings: [], fetched: 0, inserted: 0, updated: 0, canceled: 0, skipped: [] };

  // 1) Apartments: link listings, create new apartments, refresh Guesty photos.
  const listings = await fetchGuestyListingsFull();
  const loadProps = async () => {
    const { data, error } = await db.from("properties").select("id, name, guesty_listing_id, photo_url, retain_cleaning_fee, admin_fee_pct").order("name");
    if (error) throw new Error(error.message);
    return (data ?? []) as { id: string; name: string; guesty_listing_id: string | null; photo_url: string | null; retain_cleaning_fee: boolean; admin_fee_pct: number }[];
  };
  let props = await loadProps();
  const plan = planListings(props, listings);
  for (const l of plan.link) {
    const p = props.find((x) => x.id === l.property_id)!;
    const ids = [...new Set([...splitIds(p.guesty_listing_id), ...l.ids])].join(",");
    const { error } = await db.from("properties").update({ guesty_listing_id: ids }).eq("id", p.id);
    if (!error) out.linked++;
  }
  for (const c of plan.create) {
    const first = c.listings[0]!;
    const { name, neighborhood } = newPropertyName(first);
    const { error } = await db.from("properties").insert({
      name, neighborhood, city: first.city ?? "Rio de Janeiro", photo_url: c.listings.find((l) => l.photo)?.photo ?? null,
      guesty_listing_id: c.listings.map((l) => l.id).join(","),
    });
    if (!error) out.created.push(name);
  }
  out.manualListings = plan.manual.map((m) => ({ name: m.listing.nickname || m.listing.title, reason: m.reason }));
  if (plan.link.length || plan.create.length) props = await loadProps();
  for (const p of props) {
    const ids = splitIds(p.guesty_listing_id);
    if (!ids.length) continue;
    const mine = listings.filter((l) => ids.includes(l.id) && l.photo).sort((a, b) => Number(b.active) - Number(a.active));
    const photo = mine[0]?.photo;
    // Only Guesty photos are refreshed; a photo set by hand stays.
    if (photo && photo !== p.photo_url && (!p.photo_url || p.photo_url.includes("assets.guesty.com"))) {
      const { error } = await db.from("properties").update({ photo_url: photo }).eq("id", p.id);
      if (!error) out.photos++;
    }
  }

  // 2) Reservations.
  const now = Date.now();
  const from = ymd(now - GUESTY_PAST_DAYS * DAY), to = ymd(now + GUESTY_FUTURE_DAYS * DAY), today = ymd(now);
  const guesty = await fetchGuestyReservations(from, to, { updatedSince });
  out.fetched = guesty.length;
  const listingToProp = new Map<string, (typeof props)[number]>();
  for (const p of props) for (const lid of splitIds(p.guesty_listing_id)) listingToProp.set(lid, p);
  const byProp = new Map<string, typeof guesty>();
  for (const g of guesty) {
    const p = listingToProp.get(g.listingId);
    if (p) byProp.set(p.id, [...(byProp.get(p.id) ?? []), g]);
  }
  for (const [pid, gs] of byProp) {
    const p = props.find((x) => x.id === pid)!;
    const lo = gs.reduce((m, g) => (g.checkIn < m ? g.checkIn : m), to), hi = gs.reduce((m, g) => (g.checkOut > m ? g.checkOut : m), from);
    const { data: hubRows, error } = await db.from("reservations").select(HUB_COLS).eq("property_id", pid)
      .lte("check_in", ymd(Date.parse(hi) + 3 * DAY)).gte("check_out", ymd(Date.parse(lo) - 3 * DAY)).limit(5000);
    if (error) throw new Error(error.message);
    const hub = (hubRows ?? []) as HubRes[];
    const policy = { retain_cleaning_fee: p.retain_cleaning_fee, admin_fee_pct: Number(p.admin_fee_pct) };
    for (const a of autoActions(compare(pid, policy, gs, hub, today), hub)) {
      const g = a.row.guesty!;
      const fields = {
        guesty_id: g.id, guest_name: g.guest, check_in: g.checkIn, check_out: g.checkOut, total_value: guestyGross(g),
        cleaning_fee: g.cleaning, channel_fee: g.channelFee, base_value: g.base,
      };
      if (a.type === "skip") {
        out.skipped.push({ apt: p.name, guest: g.guest, dates: `${g.checkIn} → ${g.checkOut}`, reason: a.reason });
      } else if (a.type === "insert") {
        const { error: e } = await db.from("reservations").insert({
          ...fields, property_id: pid, channel: `${g.channel} (Guesty)`, status: "booked",
          override_note: `Guesty · reserva ${g.code ?? g.id}`, synced_at: new Date().toISOString(),
        });
        if (e) out.skipped.push({ apt: p.name, guest: g.guest, dates: `${g.checkIn} → ${g.checkOut}`, reason: e.message }); else out.inserted++;
      } else if (a.type === "update") {
        const h = a.row.hub!;
        const same = h.check_in === g.checkIn && h.check_out === g.checkOut && Number(h.base_value) === g.base && Number(h.total_value) === fields.total_value && Number(h.channel_fee) === g.channelFee && Number(h.cleaning_fee) === g.cleaning;
        if (same) continue;
        const { error: e } = await db.from("reservations").update({ ...fields, status: "booked", synced_at: new Date().toISOString() }).eq("id", h.id);
        if (!e) out.updated++;
      } else {
        const { error: e } = await db.from("reservations").update({ status: "canceled", synced_at: new Date().toISOString() }).eq("id", a.row.hub!.id);
        if (!e) out.canceled++;
      }
    }
  }
  out.skipped = out.skipped.slice(0, 50);
  return out;
}
