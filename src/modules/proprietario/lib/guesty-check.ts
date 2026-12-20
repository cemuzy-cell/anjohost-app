import { competenceOf, effectiveValue, type Reservation } from "./finance";

export type GuestyRes = {
  id: string; code: string | null; listingId: string; listingName: string | null;
  checkIn: string; checkOut: string; status: string; channel: string; guest: string | null;
  payout: number; totalPaid: number; hostPayout: number; cleaning: number; channelFee: number;
};
export type HubRes = {
  id: string; property_id: string; guest_name: string | null; check_in: string; check_out: string;
  total_value: number; override_value: number | null; override_note: string | null; base_value: number | null;
  channel_fee: number | null; cleaning_fee?: number | null; channel: string | null; status: string | null; stays_id: string | null; guesty_id: string | null;
};
export type Policy = { retain_cleaning_fee: boolean; admin_fee_pct: number };

export type CheckKind = "ok" | "value" | "dates" | "missing" | "canceled" | "only_hub";
export type CheckRow = {
  kind: CheckKind; property_id: string; period: "past" | "future";
  guesty: (GuestyRes & { base: number }) | null;
  hub: (HubRes & { value: number }) | null;
  diff: number; competence: string; commission: number;
};

/** Direct and booking-site reservations treat Suhcasa as the channel: a 10% channel fee on the reservation value (before taxes). */
export const SUHCASA_DIRECT_FEE_PCT = 10;
export const isSuhcasaDirect = (channel: string) => channel === "Direta" || channel === "Site";
export const suhcasaDirectFee = (channel: string, value: number) =>
  isSuhcasaDirect(channel) ? Math.round(Math.max(0, value) * SUHCASA_DIRECT_FEE_PCT) / 100 : 0;

const ACTIVE = new Set(["confirmed", "reserved", "checked_in", "checked_out"]);
export const isGuestyActive = (s: string) => ACTIVE.has(s.toLowerCase());
const DAY = 86400000;
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/** Base used by the hub for a Guesty reservation, following the apartment's policy:
 *  payout after channel fee, without taxes, minus the Guesty cleaning fee of that reservation (kept in when the apartment
 *  does not retain it, and not charged when it is larger than the payout). */
export function guestyBase(g: Pick<GuestyRes, "payout" | "cleaning">, p: Policy) {
  const payout = Math.max(0, g.payout);
  const v = p.retain_cleaning_fee && g.cleaning <= payout ? payout - g.cleaning : payout;
  return Math.max(0, Math.round(v * 100) / 100);
}
/** Gross value stored in total_value when importing (payout + channel fee). */
export const guestyGross = (g: Pick<GuestyRes, "payout" | "channelFee">) => Math.round((g.payout + g.channelFee) * 100) / 100;

/** Same rule as finance.effectiveValue. */
export const hubValue = (r: HubRes, p: Policy) => effectiveValue(r as unknown as Reservation, p.retain_cleaning_fee);

/** Competence month (YYYY-MM) by channel: Booking/Expedia/Decolar/Hoteis/Vrbo = check-out, others = check-in. */
export function competenceMonth(channel: string, checkIn: string, checkOut: string) {
  const c = competenceOf({ channel } as Reservation);
  return (c === "checkout" ? checkOut : checkIn).slice(0, 7);
}

export function compare(
  propertyId: string, policy: Policy, guesty: GuestyRes[], hub: HubRes[], today: string, tolerance = 1,
): CheckRow[] {
  const rows: CheckRow[] = [];
  const used = new Set<string>();
  const first = (n: string | null | undefined) => (n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/)[0] ?? "";
  const sameGuest = (h: HubRes, g: GuestyRes) => !!first(g.guest) && first(h.guest_name) === first(g.guest);
  const pick = (list: HubRes[], g: GuestyRes) => list.find((h) => sameGuest(h, g)) ?? list[0];
  const strong = (g: GuestyRes) => {
    const free = hub.filter((h) => !used.has(h.id) && (!h.guesty_id || h.guesty_id === g.id));
    const exact = free.filter((h) => h.check_in === g.checkIn && h.check_out === g.checkOut);
    return (
      free.find((h) => h.guesty_id === g.id) ??
      (g.code && g.code.length >= 5 ? free.find((h) => `${h.override_note ?? ""} ${h.stays_id ?? ""}`.includes(g.code!)) : undefined) ??
      pick(exact.filter((h) => h.status !== "canceled"), g) ??
      pick(exact, g)
    );
  };
  const near = (g: GuestyRes) =>
    pick(hub.filter((h) => !used.has(h.id) && (!h.guesty_id || h.guesty_id === g.id) && h.status !== "canceled" && days(h.check_in, g.checkIn) <= 2 && days(h.check_out, g.checkOut) <= 2), g);
  const period = (ci: string, co: string): "past" | "future" => (co <= today ? "past" : ci > today || co > today ? "future" : "past");
  // Active Guesty reservations claim hub rows first so a canceled twin never steals the match.
  const ordered = [...guesty]
    .filter((g) => (isGuestyActive(g.status) || /cancel/i.test(g.status)) && g.channel !== "Proprietário") // skip inquiries/declined and owner stays
    .sort((a, b) => Number(isGuestyActive(b.status)) - Number(isGuestyActive(a.status)));
  // Two passes: exact matches (id, code, same dates) first, so a nearby reservation never takes another one's row.
  const matched = new Map<string, HubRes>();
  for (const pass of [strong, near]) {
    for (const g of ordered) {
      if (matched.has(g.id)) continue;
      const h = pass(g);
      if (h) { used.add(h.id); matched.set(g.id, h); }
    }
  }
  for (const g of ordered) {
    const active = isGuestyActive(g.status);
    const h = matched.get(g.id);
    const base = guestyBase(g, policy);
    const hv = h ? hubValue(h, policy) : 0;
    let kind: CheckKind;
    if (!active) { if (!h || h.status === "canceled") continue; kind = "canceled"; }
    else if (!h) kind = "missing";
    else if (h.check_in !== g.checkIn || h.check_out !== g.checkOut) kind = "dates";
    else if (Math.abs(hv - base) > tolerance) kind = "value";
    else kind = "ok";
    const value = kind === "canceled" ? hv : base;
    rows.push({
      kind, property_id: propertyId, period: period(g.checkIn, g.checkOut),
      guesty: { ...g, base }, hub: h ? { ...h, value: hv } : null,
      diff: h ? Math.round((base - hv) * 100) / 100 : base,
      competence: competenceMonth(g.channel, g.checkIn, g.checkOut),
      commission: Math.round(value * policy.admin_fee_pct) / 100,
    });
  }
  for (const h of hub) {
    if (used.has(h.id) || h.status === "canceled") continue;
    const hv = hubValue(h, policy);
    rows.push({
      kind: "only_hub", property_id: propertyId, period: period(h.check_in, h.check_out), guesty: null, hub: { ...h, value: hv },
      diff: -hv, competence: competenceMonth(h.channel ?? "", h.check_in, h.check_out), commission: Math.round(hv * policy.admin_fee_pct) / 100,
    });
  }
  return rows;
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** "Copa 15 - CM 03", "15", "Copacabana 15 Recriação" → "copa:15". Number-only names are Copacabana units. */
export function listingKey(name: string) {
  const base = name.split(" - ")[0]!.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/recriacao|\boff\b/g, " ");
  const num = base.match(/\d+/)?.[0];
  if (!num) return null;
  let area = base.replace(/\d+/g, " ").replace(/[^a-z ]/g, " ").trim().replace(/\s+/g, " ");
  if (area === "copacabana" || area === "") area = "copa";
  return `${area}:${Number(num)}`;
}
export const splitIds = (v: string | null | undefined) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** Suggests Guesty listings for each hub property: exact name, else same area + number (includes recreated listings). */
export function matchListings(props: { id: string; name: string }[], listings: { id: string; name: string }[]) {
  const out = new Map<string, string[]>();
  const keyCount = new Map<string, number>();
  for (const p of props) { const k = listingKey(p.name); if (k) keyCount.set(k, (keyCount.get(k) ?? 0) + 1); }
  for (const p of props) {
    const n = norm(p.name);
    const exact = listings.filter((l) => norm(l.name) === n);
    const k = listingKey(p.name);
    const byKey = k && keyCount.get(k) === 1 ? listings.filter((l) => listingKey(l.name) === k) : [];
    const ids = [...new Set([...exact, ...byKey].map((l) => l.id))];
    if (ids.length) out.set(p.id, ids);
  }
  return out;
}

/** Whether the suggested correction can be applied safely. Stays rows are owned by the Stays sync. */
export function applyBlock(r: CheckRow): string | null {
  if (!r.guesty) return null;
  if (r.kind === "canceled" && r.hub?.stays_id) return "Ativa na Stays — confira lá";
  if (r.kind === "dates" && r.hub?.stays_id) return "Datas vêm da Stays";
  if ((r.kind === "value" || r.kind === "missing") && r.guesty.base === 0) return "Guesty sem valor";
  return null;
}

// ---------- Automatic Guesty sync (pure rules) ----------

/** Loose apartment key: first area word + first number ("SUH Copacabana 187 Modern" → "copa:187", "Barra da Tijuca 02" → "barra:2"). */
export function looseKey(name: string | null | undefined) {
  const s = (name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^\W*suh\s+/, "").replace(/recriacao|\boff\b/g, " ");
  const m = s.match(/^([^0-9]*?)(\d+)/);
  if (!m) return null;
  let area = (m[1] ?? "").replace(/[^a-z ]/g, " ").trim().split(/\s+/)[0] ?? "";
  if (!area || area === "copacabana") area = "copa";
  return `${area}:${Number(m[2])}`;
}
const areaWord = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").trim().split(/\s+/)[0] ?? "";

export type SyncListing = { id: string; nickname: string; title: string; active: boolean };
export type SyncProp = { id: string; name: string; guesty_listing_id: string | null };
export type ListingPlan<L extends SyncListing = SyncListing> = {
  link: { property_id: string; ids: string[] }[];
  create: { key: string; listings: L[] }[];
  manual: { listing: L; reason: string }[];
};

/** Decides, for every Guesty listing not yet tied to an apartment, whether to link it, create a new apartment, or leave it for the master.
 *  Only unambiguous cases are automatic: nickname and title must point to the same apartment, and exactly one apartment may match. */
export function planListings<L extends SyncListing>(props: SyncProp[], listings: L[]): ListingPlan<L> {
  const plan: ListingPlan<L> = { link: [], create: [], manual: [] };
  const linked = new Set(props.flatMap((p) => splitIds(p.guesty_listing_id)));
  const add = new Map<string, string[]>();
  for (const [pid, ids] of matchListings(props.filter((p) => !p.guesty_listing_id), listings.map((l) => ({ id: l.id, name: l.nickname || l.title })))) {
    const fresh = ids.filter((i) => !linked.has(i));
    if (fresh.length) { add.set(pid, fresh); fresh.forEach((i) => linked.add(i)); }
  }
  const unnumbered = props.filter((p) => !p.guesty_listing_id && !add.has(p.id) && !looseKey(p.name)).map((p) => areaWord(p.name));
  const creates = new Map<string, L[]>();
  for (const l of listings) {
    if (linked.has(l.id)) continue;
    const kn = looseKey(l.nickname), kt = looseKey(l.title);
    if (kn && kt && kn !== kt) { if (l.active) plan.manual.push({ listing: l, reason: "apelido e título indicam apartamentos diferentes" }); continue; }
    const k = kn ?? kt;
    if (!k) { if (l.active) plan.manual.push({ listing: l, reason: "sem número do apartamento" }); continue; }
    const matches = props.filter((p) => looseKey(p.name) === k);
    if (matches.length === 1) { const pid = matches[0]!.id; add.set(pid, [...(add.get(pid) ?? []), l.id]); continue; }
    if (matches.length > 1) { if (l.active) plan.manual.push({ listing: l, reason: `${matches.length} apartamentos com o mesmo número` }); continue; }
    if (!l.active) continue; // old listings with no apartment in the hub
    if (unnumbered.includes(k.split(":")[0]!)) { plan.manual.push({ listing: l, reason: "existe apartamento do mesmo bairro sem número" }); continue; }
    creates.set(k, [...(creates.get(k) ?? []), l]);
  }
  plan.link = [...add].map(([property_id, ids]) => ({ property_id, ids }));
  plan.create = [...creates].map(([key, ls]) => ({ key, listings: ls }));
  return plan;
}

const AREA_NAMES: Record<string, string> = {
  copa: "Copacabana", centro: "Centro", lapa: "Lapa", flamengo: "Flamengo", gloria: "Glória", botafogo: "Botafogo", barra: "Barra da Tijuca",
  leme: "Leme", ipanema: "Ipanema", laranjeiras: "Laranjeiras", catete: "Catete", lagoa: "Lagoa", arpoador: "Arpoador", leblon: "Leblon",
};
/** Name and neighborhood for an apartment created from a Guesty listing ("187" → "Copa 187"). */
export function newPropertyName(l: SyncListing) {
  const nick = l.nickname.replace(/\s*-\s*off\b/i, "").replace(/recria[cç][aã]o/i, "").trim();
  const k = looseKey(nick) ?? looseKey(l.title);
  const area = k?.split(":")[0] ?? "";
  return { name: /^\d+$/.test(nick) ? `Copa ${nick}` : nick || l.title, neighborhood: AREA_NAMES[area] ?? null };
}

/** A hub row the Guesty sync owns: created from Guesty (channel "… (Guesty)"), tied to that Guesty reservation, not from Stays. */
export const isGuestyOwned = (h: HubRes, guestyId: string) => h.guesty_id === guestyId && !h.stays_id && /\(Guesty\)$/.test(h.channel ?? "");

export type AutoAction =
  | { type: "insert"; row: CheckRow }
  | { type: "update"; row: CheckRow }
  | { type: "cancel"; row: CheckRow }
  | { type: "skip"; row: CheckRow; reason: string };

/** What the automatic sync does with each comparison row. Guesty only completes the hub: Stays rows and master-imported rows are never touched;
 *  a missing reservation is added only when no active reservation already occupies those nights; Booking without channel fee stays manual. */
export function autoActions(rows: CheckRow[], hub: HubRes[]): AutoAction[] {
  const out: AutoAction[] = [];
  const overlaps = (pid: string, ci: string, co: string, except?: string) =>
    hub.some((h) => h.property_id === pid && h.id !== except && h.status !== "canceled" && h.check_in < co && h.check_out > ci);
  for (const r of rows) {
    const g = r.guesty;
    if (!g || r.kind === "ok" || r.kind === "only_hub") continue;
    const manualBooking = g.channel === "Booking" && !(g.channelFee > 0);
    if (r.kind === "missing") {
      if (g.base <= 0) out.push({ type: "skip", row: r, reason: "Guesty sem valor" });
      else if (manualBooking) out.push({ type: "skip", row: r, reason: "Booking sem taxa de canal — correção manual" });
      else if (overlaps(r.property_id, g.checkIn, g.checkOut)) out.push({ type: "skip", row: r, reason: "já existe reserva nessas noites" });
      else out.push({ type: "insert", row: r });
      continue;
    }
    const h = r.hub;
    if (!h || !isGuestyOwned(h, g.id)) continue; // Stays or master rows: only the Conferência Guesty changes them
    if (r.kind === "canceled") out.push({ type: "cancel", row: r });
    else if (manualBooking || g.base <= 0) out.push({ type: "skip", row: r, reason: "valor da Guesty precisa de correção manual" });
    else if (r.kind === "dates" && overlaps(r.property_id, g.checkIn, g.checkOut, h.id)) out.push({ type: "skip", row: r, reason: "novas datas colidem com outra reserva" });
    else out.push({ type: "update", row: r });
  }
  return out;
}

/** Summary of one automatic Guesty sync run (shown in the Hub Master). */
export type GuestySyncInfo = {
  full: boolean; linked: number; created: string[]; photos: number; manualListings: { name: string; reason: string }[];
  fetched: number; inserted: number; updated: number; canceled: number; skipped: { apt: string; guest: string | null; dates: string; reason: string }[];
};
