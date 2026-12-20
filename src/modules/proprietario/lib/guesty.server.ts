// Server-only Guesty Open API helpers. Tokens are limited by Guesty (few per day), so they are cached in integration_tokens.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
import { suhcasaDirectFee } from "./guesty-check";
import { effectiveMarkups, nightlyRate, type Markup } from "./nightly-rates";

const API = "https://open-api.guesty.com/v1";

async function admin() {
  return (await import("@/modules/proprietario/integrations/supabase/client.server")).supabaseAdmin as Any;
}

async function getToken(): Promise<string> {
  const db = await admin();
  const { data } = await db.from("integration_tokens").select("token, expires_at").eq("name", "guesty").maybeSingle();
  if (data?.token && new Date(data.expires_at).getTime() - Date.now() > 10 * 60000) return data.token as string;
  const id = process.env["GUESTY_CLIENT_ID"];
  const secret = process.env["GUESTY_CLIENT_SECRET"];
  if (!id || !secret) throw new Error("Credenciais da Guesty não configuradas");
  const res = await fetch("https://open-api.guesty.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "open-api", client_id: id, client_secret: secret }).toString(),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Guesty login [${res.status}]: ${text.slice(0, 300)}`);
  const j = JSON.parse(text);
  const exp = new Date(Date.now() + Number(j.expires_in ?? 86400) * 1000).toISOString();
  await db.from("integration_tokens").upsert({ name: "guesty", token: j.access_token, expires_at: exp, updated_at: new Date().toISOString() });
  return j.access_token as string;
}

async function get(path: string, params: Record<string, string>): Promise<Any> {
  const token = await getToken();
  const url = `${API}${path}?${new URLSearchParams(params).toString()}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    const text = await res.text();
    if (res.status === 401) {
      const db = await admin();
      await db.from("integration_tokens").delete().eq("name", "guesty");
    }
    if (!res.ok) throw new Error(`Guesty [${res.status}]: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  }
  throw new Error("Guesty: limite de requisições atingido, tente em 1 minuto");
}

export type GuestyListing = { id: string; name: string };
export async function fetchGuestyListings(): Promise<GuestyListing[]> {
  const out: GuestyListing[] = [];
  for (let skip = 0; skip < 3000; skip += 100) {
    const j = await get("/listings", { fields: "_id nickname title", limit: "100", skip: String(skip) });
    const rows: Any[] = j.results ?? [];
    out.push(...rows.map((l) => ({ id: String(l._id), name: String(l.nickname || l.title || l._id) })));
    if (rows.length < 100) break;
  }
  return out;
}

export type GuestyListingFull = { id: string; nickname: string; title: string; active: boolean; city: string | null; photo: string | null };
export async function fetchGuestyListingsFull(): Promise<GuestyListingFull[]> {
  const out: GuestyListingFull[] = [];
  for (let skip = 0; skip < 3000; skip += 100) {
    const j = await get("/listings", { fields: "_id nickname title active address.city picture", limit: "100", skip: String(skip) });
    const rows: Any[] = j.results ?? [];
    out.push(...rows.map((l) => ({
      id: String(l._id), nickname: String(l.nickname ?? "").trim(), title: String(l.title ?? "").trim(), active: !!l.active,
      city: l.address?.city ?? null, photo: l.picture?.regular ?? l.picture?.large ?? l.picture?.thumbnail ?? null,
    })));
    if (rows.length < 100) break;
  }
  return out;
}

export type GuestyReservation = {
  id: string; code: string | null; listingId: string; listingName: string | null;
  checkIn: string; checkOut: string; status: string; channel: string; guest: string | null;
  payout: number; totalPaid: number; hostPayout: number; cleaning: number; channelFee: number;
};

export function channelName(source: string | null | undefined, platform: string | null | undefined) {
  const s = `${platform ?? ""} ${source ?? ""}`.toLowerCase();
  if (/airbnb/.test(s)) return "Airbnb";
  if (/booking/.test(s)) return "Booking";
  if (/expedia/.test(s)) return "Expedia";
  if (/decolar/.test(s)) return "Decolar";
  if (/hoteis|hotels/.test(s)) return "Hoteis.com";
  if (/vrbo|homeaway/.test(s)) return "Vrbo";
  if (/owner/.test(s)) return "Proprietário";
  if (/website|bookingengine/.test(s)) return "Site";
  return "Direta";
}

/** Channel fee: Guesty's host service fee, plus the Suhcasa channel fee on direct/site bookings. */
function channelFeeOf(m: Any, hostPayout: number, channel: string) {
  const sub = m.subTotalPrice != null ? Number(m.subTotalPrice) : hostPayout;
  return Math.round((Number(m.hostServiceFee ?? 0) + suhcasaDirectFee(channel, sub)) * 100) / 100;
}

/** Payout before taxes and after the channel fee. Airbnb/Expedia already deduct the fee (a negative "channel fee" invoice line); Booking/direct do not. */
function netPayout(m: Any, hostPayout: number, channel: string) {
  const fee = channelFeeOf(m, hostPayout, channel);
  const sub = m.subTotalPrice != null ? Number(m.subTotalPrice) : hostPayout;
  const items: Any[] = Array.isArray(m.invoiceItems) ? m.invoiceItems : [];
  const deducted = /airbnb|expedia|vrbo/i.test(channel) || items.some((i) => /channel fee|channel commission/i.test(String(i.title ?? "")) && Number(i.amount) < 0);
  const paid = hostPayout - Math.max(0, Number(m.totalTaxes ?? 0));
  return Math.round((deducted ? Math.min(sub, paid) : sub - fee) * 100) / 100;
}

/** Reservations overlapping [from, to]; with `updatedSince`, only those changed in Guesty since then (incremental sync). */
export async function fetchGuestyReservations(from: string, to: string, opts: { updatedSince?: string | undefined } = {}): Promise<GuestyReservation[]> {
  const filters = JSON.stringify([
    { field: "checkIn", operator: "$lte", value: `${to}T23:59:59.000Z` },
    { field: "checkOut", operator: "$gte", value: `${from}T00:00:00.000Z` },
    ...(opts.updatedSince ? [{ field: "lastUpdatedAt", operator: "$gte", value: opts.updatedSince }] : []),
  ]);
  const fields = "_id confirmationCode listingId listing.nickname listing.title checkIn checkOut checkInDateLocalized checkOutDateLocalized status source integration.platform guest.fullName money.totalPaid money.hostPayout money.fareCleaning money.hostServiceFee money.subTotalPrice money.totalTaxes money.invoiceItems";
  const out: GuestyReservation[] = [];
  for (let skip = 0; skip < 20000; skip += 100) {
    const j = await get("/reservations", { fields, filters, limit: "100", skip: String(skip), sort: "checkIn" });
    const rows: Any[] = j.results ?? [];
    for (const r of rows) {
      const m = r.money ?? {};
      const total = Number(m.totalPaid ?? 0);
      const payout = Number(m.hostPayout ?? total);
      out.push({
        id: String(r._id),
        code: r.confirmationCode ? String(r.confirmationCode) : null,
        listingId: String(r.listingId ?? ""),
        listingName: r.listing?.nickname ?? r.listing?.title ?? null,
        checkIn: String(r.checkInDateLocalized ?? r.checkIn ?? "").slice(0, 10),
        checkOut: String(r.checkOutDateLocalized ?? r.checkOut ?? "").slice(0, 10),
        status: String(r.status ?? ""),
        channel: channelName(r.source, r.integration?.platform),
        guest: r.guest?.fullName ?? null,
        payout: netPayout(m, payout, channelName(r.source, r.integration?.platform)),
        totalPaid: total,
        hostPayout: payout,
        cleaning: Number(m.fareCleaning ?? 0),
        channelFee: channelFeeOf(m, payout, channelName(r.source, r.integration?.platform)),
      });
    }
    if (rows.length < 100) break;
  }
  return out;
}

async function send(method: "PUT" | "POST", path: string, body: unknown): Promise<Any> {
  const token = await getToken();
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${API}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    const text = await res.text();
    if (res.status === 401) await (await admin()).from("integration_tokens").delete().eq("name", "guesty");
    if (!res.ok) throw new Error(`Guesty [${res.status}]: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  }
  throw new Error("Guesty: limite de requisições atingido, tente em 1 minuto");
}

const lastNight = (checkOut: string) => new Date(Date.parse(`${checkOut}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

/** Active Guesty listings among the apartment's IDs (recreated listings keep old inactive IDs). */
async function activeListings(ids: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const id of ids) {
    try {
      const l = await get(`/listings/${id}`, { fields: "_id active" });
      if (l?.active !== false) out.push(id);
    } catch { /* deleted listing */ }
  }
  return out;
}

/**
 * Blocks the nights [checkIn, checkOut) as an owner block in Guesty, so every channel closes the dates.
 * Refuses when a night is already booked/reserved there, so a guest reservation is never covered.
 */
export async function blockGuestyDates(ids: string[], checkIn: string, checkOut: string, note: string): Promise<string[]> {
  const listings = await activeListings(ids);
  if (!listings.length) throw new Error("Nenhum anúncio ativo da Guesty ligado ao apartamento");
  const end = lastNight(checkOut);
  for (const id of listings) {
    const cal = await get(`/availability-pricing/api/calendar/listings/${id}`, { startDate: checkIn, endDate: end });
    const busy = ((cal?.data?.days ?? []) as Any[]).filter((d) => d.blocks?.r || d.blocks?.b || d.blocks?.o).map((d) => String(d.date).slice(0, 10));
    if (busy.length) throw new Error(`Datas já ocupadas na Guesty: ${busy.join(", ")}`);
  }
  for (const id of listings) {
    await send("PUT", `/availability-pricing/api/calendar/listings/${id}`, { startDate: checkIn, endDate: end, status: "unavailable", blockReason: "Owner block", note });
  }
  return listings;
}

/** Releases nights previously blocked by blockGuestyDates. */
export async function unblockGuestyDates(ids: string[], checkIn: string, checkOut: string): Promise<void> {
  for (const id of ids) {
    await send("PUT", `/availability-pricing/api/calendar/listings/${id}`, { startDate: checkIn, endDate: lastNight(checkOut), status: "available", note: "" });
  }
}

/** Accommodation-only estimate; never a verified OTA quote or an owner payout. */
export async function fetchFutureGuestyRates(ids: string[], from: string, to: string) {
  const listings = await Promise.all(ids.map((id) => get(`/listings/${id}`, { fields: "_id active markups useAccountMarkups integrations.platform prices.currency" })));
  const active = listings.filter((l) => l.active === true);
  if (active.length !== 1) return { days: [], notice: active.length ? "Mais de um anúncio ativo na Guesty: a Anjo Host precisa confirmar o vínculo." : "Nenhum anúncio ativo vinculado na Guesty." };
  const listing = active[0];
  if (!listing) return { days: [], notice: "Anúncio indisponível." };
  const account = listing.useAccountMarkups === true ? await get("/accounts/me", { fields: "markups" }) : {};
  const markups = effectiveMarkups(listing, (account.markups ?? {}) as Record<string, Markup>);
  const calendar = await get(`/availability-pricing/api/calendar/listings/${listing._id}`, { startDate: from, endDate: to });
  const channels = new Set((listing.integrations ?? []).map((i: Any) => i.platform));
  return {
    notice: null,
    days: ((calendar?.data?.days ?? []) as Any[]).map((d) => ({
      date: String(d.date).slice(0, 10), currency: String(d.currency ?? listing.prices?.currency ?? "BRL"),
      base: d.price == null || !Number.isFinite(Number(d.price)) ? null : Number(d.price),
      airbnb: channels.has("airbnb2") ? nightlyRate(d.price, markups["airbnb2"]) : null,
      booking: channels.has("bookingCom") ? nightlyRate(d.price, markups["bookingCom"]) : null,
      status: d.status === "available" ? "Livre" : d.status === "booked" || d.blocks?.b || d.blocks?.r ? "Reservada" : "Bloqueada",
      minNights: Number(d.minNights ?? 1),
    })),
  };
}
