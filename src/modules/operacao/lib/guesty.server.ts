// Server-only Guesty Open API helpers. Never import from client code.
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickGuestPhone } from "@/modules/operacao/lib/phone";

const API = "https://open-api.guesty.com/v1";
const TOKEN_URL = "https://open-api.guesty.com/oauth2/token";
const PROVIDER = "guesty";

export class GuestyError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Admin = SupabaseClient;

/**
 * Guesty allows only 5 token requests per 24h per client, so the token is cached
 * in the database and reused until ~1h before it expires.
 */
async function getToken(admin: Admin, forceNew = false): Promise<string> {
  if (!forceNew) {
    const { data } = await admin
      .from("integration_state")
      .select("access_token, token_expires_at")
      .eq("provider", PROVIDER)
      .maybeSingle();
    if (
      data?.access_token &&
      data.token_expires_at &&
      new Date(data.token_expires_at).getTime() - Date.now() > 60 * 60 * 1000
    ) {
      return data.access_token;
    }
  }

  const clientId = process.env["GUESTY_CLIENT_ID"];
  const clientSecret = process.env["GUESTY_CLIENT_SECRET"];
  if (!clientId || !clientSecret) {
    throw new GuestyError(500, "Credenciais da Guesty não configuradas.");
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "open-api",
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Guesty token request failed [${res.status}]: ${body}`);
    if (res.status === 429) {
      throw new GuestyError(429, "Limite diário de acesso da Guesty atingido. Tente novamente mais tarde.");
    }
    throw new GuestyError(res.status, "A Guesty recusou as credenciais (Client ID / Secret).");
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  const expiresAt = new Date(Date.now() + json.expires_in * 1000).toISOString();
  await admin.from("integration_state").upsert({
    provider: PROVIDER,
    access_token: json.access_token,
    token_expires_at: expiresAt,
    updated_at: new Date().toISOString(),
  });
  return json.access_token;
}

async function guestyGet<T>(admin: Admin, path: string, retried = false): Promise<T> {
  const token = await getToken(admin, retried);
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 && !retried) return guestyGet<T>(admin, path, true);
  if (!res.ok) {
    const body = await res.text();
    console.error(`Guesty request failed [${res.status}] ${path}: ${body}`);
    throw new GuestyError(res.status, `Guesty respondeu com erro ${res.status}.`);
  }
  return (await res.json()) as T;
}

type V3Reservation = {
  reservationId: string;
  confirmationCode?: string;
  status?: string;
  guestId?: string;
  checkIn?: string;
  checkOut?: string;
  checkInDateLocalized?: string;
  source?: string;
  channel?: string;
  createdAt?: string;
  bookingDate?: string;
  notes?: { guest?: string; specialRequests?: string };
  stay?: { listingId?: string; guestsCount?: number; checkIn?: string; checkOut?: string }[];
};

export type GuestyCheckin = {
  external_id: string;
  confirmation_code: string | null;
  guest_name: string;
  property: string;
  listing_id: string | null;
  checkin_at: string;
  checkout_at: string | null;
  /** Arrival time set on the reservation when it differs from the listing default. */
  arrival_time: string | null;
  guests_count: number | null;
  channel: string | null;
  booked_at: string | null;
  canceled: boolean;
};

const KEEP = new Set(["confirmed", "reserved", "checked_in", "checked_out", "canceled", "cancelled"]);

/**
 * Guesty sends the property's local wall-clock time with a "Z" suffix
 * (15:00 check-in arrives as "...T15:00:00.000Z"). SuhCasa listings are all in
 * America/Sao_Paulo (UTC-3, no daylight saving), so re-anchor to -03:00.
 */
export function guestyLocalToIso(value: string) {
  const local = value.slice(0, 19); // YYYY-MM-DDTHH:mm:ss
  return new Date(`${local}-03:00`).toISOString();
}

/** Reservations checking in between two local dates (YYYY-MM-DD, inclusive). */
export async function fetchGuestyCheckins(
  admin: Admin,
  fromDate: string,
  toDate: string,
  /** external_id -> guest name already stored; skips the per-guest lookup for them. */
  knownNames: Map<string, string> = new Map(),
): Promise<GuestyCheckin[]> {
  const all: V3Reservation[] = [];
  for (let page = 0; page < 10; page++) {
    const qs = new URLSearchParams({
      limit: "100",
      skip: String(page * 100),
      sort: "checkIn",
      "filter[checkIn][gte]": fromDate,
      "filter[checkIn][lte]": toDate,
    });
    const data = await guestyGet<{ results: V3Reservation[]; pagination?: { hasMore?: boolean } }>(
      admin,
      `/reservations-v3/search?${qs.toString()}`,
    );
    all.push(...(data.results ?? []));
    if (!data.pagination?.hasMore) break;
  }

  const relevant = all.filter((r) => !r.status || KEEP.has(r.status.toLowerCase()));

  // Property names (batched)
  const listingIds = [...new Set(relevant.map((r) => r.stay?.[0]?.listingId).filter(Boolean))] as string[];
  const listingNames = new Map<string, string>();
  const listingDefaultCheckIn = new Map<string, string>();
  for (let i = 0; i < listingIds.length; i += 100) {
    const ids = listingIds.slice(i, i + 100).join(",");
    const qs = new URLSearchParams({ ids, fields: "_id title nickname defaultCheckInTime", limit: "100" });
    const data = await guestyGet<{
      results: { _id: string; title?: string; nickname?: string; defaultCheckInTime?: string }[];
    }>(
      admin,
      `/listings?${qs.toString()}`,
    );
    for (const l of data.results ?? []) {
      listingNames.set(l._id, l.nickname || l.title || "");
      if (l.defaultCheckInTime) listingDefaultCheckIn.set(l._id, l.defaultCheckInTime);
    }
  }

  // Guest names (one call per guest, small batches to respect rate limits)
  const guestIds = [
    ...new Set(
      relevant
        .filter((r) => !knownNames.has(`guesty:${r.reservationId}`))
        .map((r) => r.guestId)
        .filter(Boolean),
    ),
  ] as string[];
  const guestNames = new Map<string, string>();
  for (let i = 0; i < guestIds.length; i += 5) {
    await Promise.all(
      guestIds.slice(i, i + 5).map(async (id) => {
        try {
          const g = await guestyGet<{ fullName?: string; firstName?: string; lastName?: string }>(
            admin,
            `/guests-crud/${encodeURIComponent(id)}?fields=${encodeURIComponent("fullName firstName lastName")}`,
          );
          guestNames.set(id, g.fullName || [g.firstName, g.lastName].filter(Boolean).join(" "));
        } catch {
          // Guest name is optional; keep syncing.
        }
      }),
    );
  }

  return relevant
    .map((r): GuestyCheckin | null => {
      const stay = r.stay?.[0];
      const checkIn = r.checkIn ?? stay?.checkIn;
      if (!checkIn) return null;
      const status = (r.status ?? "").toLowerCase();
      return {
        external_id: `guesty:${r.reservationId}`,
        confirmation_code: r.confirmationCode ?? null,
        guest_name:
          (r.guestId && guestNames.get(r.guestId)) ||
          knownNames.get(`guesty:${r.reservationId}`) ||
          r.confirmationCode ||
          "Hóspede Guesty",
        property: (stay?.listingId && listingNames.get(stay.listingId)) || "",
        listing_id: stay?.listingId ?? null,
        checkin_at: guestyLocalToIso(checkIn),
        checkout_at: (() => {
          const out = r.checkOut ?? stay?.checkOut;
          return out ? guestyLocalToIso(out) : null;
        })(),
        arrival_time: (() => {
          const t = checkIn.slice(11, 16);
          const def = stay?.listingId ? listingDefaultCheckIn.get(stay.listingId) : undefined;
          return def && /^\d{2}:\d{2}$/.test(t) && t !== def ? t : null;
        })(),
        guests_count: stay?.guestsCount ?? null,
        channel: r.channel ?? r.source ?? null,
        booked_at: r.createdAt ?? r.bookingDate ?? null,
        canceled: status === "canceled" || status === "cancelled",
      };
    })
    .filter((x): x is GuestyCheckin => x !== null);
}

export async function recordSync(admin: Admin, error: string | null) {
  await admin.from("integration_state").upsert({
    provider: PROVIDER,
    ...(error ? {} : { last_synced_at: new Date().toISOString() }),
    last_error: error,
    updated_at: new Date().toISOString(),
  });
}

/** YYYY-MM-DD in SuhCasa's local time (Rio de Janeiro). */
export function localDate(offsetDays = 0, now: Date = new Date()) {
  const d = new Date(now.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

type CheckinStatus = "previsto" | "realizado" | "atrasado" | "problema" | "cancelado";

/**
 * Pulls Guesty reservations checking in between two local dates and upserts them
 * into checkins, keeping the team's own status, notes, in-person and code fields.
 * `db` is the caller's client (RLS as the user) or the admin client for cron.
 */
export async function syncGuestyRange(db: Admin, admin: Admin, from: string, to: string) {
  // Load what we already have around the range (±1 day covers timezone edges).
  const lo = new Date(`${from}T00:00:00-03:00`);
  lo.setUTCDate(lo.getUTCDate() - 1);
  const hi = new Date(`${to}T23:59:59-03:00`);
  hi.setUTCDate(hi.getUTCDate() + 1);
  const { data: existingRows, error: readError } = await db
    .from("checkins")
    .select("external_id, status, notes, guest_name, guest_arrival_time")
    .eq("source", "guesty")
    .gte("checkin_at", lo.toISOString())
    .lte("checkin_at", hi.toISOString());
  if (readError) throw new Error(readError.message);

  const existing = new Map<
    string,
    { status: string; notes: string; guest_name: string; guest_arrival_time: string | null }
  >();
  const knownNames = new Map<string, string>();
  for (const r of existingRows ?? []) {
    if (!r.external_id) continue;
    existing.set(r.external_id, r);
    if (r.guest_name && r.guest_name !== "Hóspede Guesty") knownNames.set(r.external_id, r.guest_name);
  }

  const items = await fetchGuestyCheckins(admin, from, to, knownNames);

  // Rows that moved dates may not be in the range read above.
  const missing = items.map((i) => i.external_id).filter((id) => !existing.has(id));
  if (missing.length) {
    const { data: more } = await db
      .from("checkins")
      .select("external_id, status, notes, guest_name, guest_arrival_time")
      .in("external_id", missing);
    for (const r of more ?? []) if (r.external_id) existing.set(r.external_id, r);
  }

  const rows = items.map((i) => {
    const prev = existing.get(i.external_id);
    return {
      external_id: i.external_id,
      confirmation_code: i.confirmation_code,
      guest_name: i.guest_name.slice(0, 200),
      property: i.property.slice(0, 200),
      listing_id: i.listing_id,
      checkin_at: i.checkin_at,
      checkout_at: i.checkout_at,
      guests_count: i.guests_count,
      channel: i.channel,
      booked_at: i.booked_at,
      source: "guesty",
      notes: prev?.notes ?? "",
      // The team's own entry wins; otherwise use the time set on the Guesty reservation.
      guest_arrival_time: prev?.guest_arrival_time ?? i.arrival_time,
      status: i.canceled
        ? ("cancelado" as const)
        : ((prev?.status as CheckinStatus | undefined) ?? ("previsto" as const)),
    };
  });

  if (rows.length) {
    const { error } = await db.from("checkins").upsert(rows, { onConflict: "external_id" });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}

type V1Reservation = {
  _id: string;
  confirmationCode?: string;
  status?: string;
  checkIn?: string;
  checkOut?: string;
  createdAt?: string;
  guestsCount?: number;
  listingId?: string;
  guest?: { fullName?: string; phone?: string; phones?: unknown };
  listing?: { nickname?: string; title?: string };
  integration?: { platform?: string };
};

const STAY_STATUSES = ["confirmed", "reserved", "checked_in"];
const STAYS_EVERY_MS = 10 * 60 * 1000;
const STAYS_AHEAD_DAYS = 14;

/**
 * Pulls every Guesty apartment and every reservation that is staying now or
 * arrives in the next 14 days, so demands can pick the apartment and guest.
 * Uses the v1 reservations report: it returns guest names, phones and listing names in one
 * call, and its dates are real UTC (unlike reservations-v3).
 */
export async function syncGuestyStays(admin: Admin) {
  const listings: { id: string; name: string; title: string; active: boolean; updated_at: string }[] = [];
  const now = new Date().toISOString();
  for (let page = 0; page < 10; page++) {
    const qs = new URLSearchParams({
      fields: "_id title nickname active",
      limit: "100",
      skip: String(page * 100),
    });
    const data = await guestyGet<{
      results: { _id: string; title?: string; nickname?: string; active?: boolean }[];
      count?: number;
    }>(admin, `/listings?${qs.toString()}`);
    for (const l of data.results ?? []) {
      listings.push({
        id: l._id,
        name: (l.nickname || l.title || "Imóvel").slice(0, 200),
        title: (l.title ?? "").slice(0, 300),
        active: l.active !== false,
        updated_at: now,
      });
    }
    if ((data.results?.length ?? 0) < 100) break;
  }
  if (listings.length) {
    const { error } = await admin.from("guesty_listings").upsert(listings, { onConflict: "id" });
    if (error) throw new Error(error.message);
  }
  const names = new Map(listings.map((l) => [l.id, l.name]));

  const filters = JSON.stringify([
    { field: "checkOut", operator: "$gte", value: localDate(0) },
    { field: "checkIn", operator: "$lte", value: localDate(STAYS_AHEAD_DAYS) },
    { field: "status", operator: "$in", value: STAY_STATUSES },
  ]);
  const stays: V1Reservation[] = [];
  for (let page = 0; page < 10; page++) {
    const qs = new URLSearchParams({
      fields:
        "_id confirmationCode status checkIn checkOut createdAt guestsCount listingId guest.fullName guest.phone guest.phones listing.nickname listing.title integration.platform",
      filters,
      sort: "checkIn",
      limit: "100",
      skip: String(page * 100),
    });
    const data = await guestyGet<{ results: V1Reservation[] }>(admin, `/reservations?${qs.toString()}`);
    stays.push(...(data.results ?? []));
    if ((data.results?.length ?? 0) < 100) break;
  }

  // Only Guesty-owned fields: the team's status, notes, arrival time, in-person
  // and assignment stay untouched on existing rows.
  // Paging can repeat a reservation; keep one row per reservation.
  const unique = [...new Map(stays.map((r) => [r._id, r])).values()];
  const rows = unique
    .filter((r) => r.checkIn)
    .map((r) => ({
      external_id: `guesty:${r._id}`,
      source: "guesty",
      confirmation_code: r.confirmationCode ?? null,
      guest_name: (r.guest?.fullName || r.confirmationCode || "Hóspede Guesty").slice(0, 200),
      guest_phone: pickGuestPhone(r.guest?.phone, r.guest?.phones),
      property: (
        (r.listingId && names.get(r.listingId)) ||
        r.listing?.nickname ||
        r.listing?.title ||
        ""
      ).slice(0, 200),
      listing_id: r.listingId ?? null,
      checkin_at: new Date(r.checkIn!).toISOString(),
      checkout_at: r.checkOut ? new Date(r.checkOut).toISOString() : null,
      guests_count: r.guestsCount ?? null,
      channel: r.integration?.platform ?? null,
      booked_at: r.createdAt ?? null,
    }));
  const known = new Set<string>();
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await admin
      .from("checkins")
      .select("external_id")
      .in("external_id", rows.slice(i, i + 200).map((r) => r.external_id));
    if (error) throw new Error(error.message);
    for (const r of data ?? []) if (r.external_id) known.add(r.external_id);
  }
  // Guests who arrived before the app knew them are already in the apartment.
  const today = localDate(0);
  const fresh = rows
    .filter((r) => !known.has(r.external_id))
    .map((r) => ({
      ...r,
      status:
        localDate(0, new Date(r.checkin_at)) < today ? ("realizado" as const) : ("previsto" as const),
    }));
  const existing = rows.filter((r) => known.has(r.external_id));
  for (const batch of [existing, fresh]) {
    for (let i = 0; i < batch.length; i += 200) {
      const { error } = await admin
        .from("checkins")
        .upsert(batch.slice(i, i + 200), { onConflict: "external_id" });
      if (error) throw new Error(error.message);
    }
  }

  await admin.from("integration_state").upsert({
    provider: PROVIDER,
    stays_synced_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  return { listings: listings.length, stays: rows.length };
}

/** Runs syncGuestyStays only when the last run is older than 10 minutes. */
export async function maybeSyncGuestyStays(admin: Admin) {
  const { data } = await admin
    .from("integration_state")
    .select("stays_synced_at")
    .eq("provider", PROVIDER)
    .maybeSingle();
  const last = data?.stays_synced_at ? new Date(data.stays_synced_at).getTime() : 0;
  if (Date.now() - last < STAYS_EVERY_MS) return null;
  return syncGuestyStays(admin);
}
