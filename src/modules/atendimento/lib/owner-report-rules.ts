// Pure rules for the owner monthly report (button in WhatsApp Proprietário conversations).
// Covered by src/test/owner-report.test.ts.
import type { Channel } from "@/modules/atendimento/lib/channels";
import { normalize } from "@/modules/atendimento/lib/suggest-context";

/** The monthly reservations report is for owners, so it only appears in owner conversations. */
export function canOwnerReport(channel: Channel): boolean {
  return channel === "whatsapp_proprietario";
}

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "YYYY-MM" of the current month in São Paulo time. */
export function currentMonth(now = Date.now()): string {
  return new Date(now - 3 * 3600_000).toISOString().slice(0, 7);
}

type Prop = { id: string; name: string; owners: string[]; ownerIds?: string[] };

const words = (s: string) => s.split(" ").filter((w) => w.length >= 3);
const hasWords = (hay: string, needle: string) => Boolean(needle) && ` ${hay} `.includes(` ${needle} `);

/** "Lapa 20 - NSF 01" → "lapa 20"; plain numbers ("104") are too vague to match on their own. */
function apartmentKey(name: string): string {
  const key = normalize(name.split(/\s+-\s+/)[0]);
  return /[a-z]/.test(key) && key.length >= 4 ? key : "";
}

function sameOwner(who: string, owner: string): boolean {
  const o = normalize(owner);
  if (!o || !who) return false;
  if (o === who) return true;
  const ow = words(o);
  const ww = words(who);
  // "Amália Cobianchi" ↔ "Amalia Maria Campos Cobianchi": every word of the shorter name is in the longer one.
  const [short, long] = ww.length <= ow.length ? [ww, ow] : [ow, ww];
  return short.length >= 2 && short.every((w) => long.includes(w));
}

/**
 * Apartments for the owner in the conversation, best first: apartments named in the contact or
 * conversation title (WhatsApp names like "Lapa 20 - Elber"), then apartments whose owner has that name.
 */
export function suggestProperties(contactName: string | null | undefined, listingName: string | null | undefined, props: Prop[]): string[] {
  const who = normalize(contactName);
  const listing = normalize(listingName);
  const byApartment = props.filter((p) => {
    const key = apartmentKey(p.name);
    return key !== "" && (hasWords(who, key) || hasWords(listing, key));
  });
  const byOwner = props.filter((p) => p.owners.some((o) => sameOwner(who, o)));
  return [...new Set([...byApartment, ...byOwner].map((p) => p.id))];
}

/** A conversation's link to Investor Hub: a whole owner (all their apartments) or one apartment. */
export type HubLink = { kind: "owner" | "property"; hub_id: string; label?: string };

/**
 * Apartments a linked conversation is about: every apartment of each linked owner plus each
 * linked apartment, in Hub order, without repeats. Links to apartments no longer in the Hub are dropped.
 */
export function linkedPropertyIds(links: HubLink[], props: Prop[]): string[] {
  const owners = new Set(links.filter((l) => l.kind === "owner").map((l) => l.hub_id));
  const apartments = new Set(links.filter((l) => l.kind === "property").map((l) => l.hub_id));
  return props
    .filter((p) => apartments.has(p.id) || (p.ownerIds ?? []).some((o) => owners.has(o)))
    .map((p) => p.id);
}

/** Owners listed in the Hub, each with how many apartments they have, sorted by name. */
export function hubOwners(props: Prop[]): Array<{ id: string; name: string; apartments: number }> {
  const map = new Map<string, { id: string; name: string; apartments: number }>();
  for (const p of props) {
    (p.ownerIds ?? []).forEach((id, i) => {
      const cur = map.get(id) ?? { id, name: p.owners[i] || "Sem nome", apartments: 0 };
      cur.apartments += 1;
      map.set(id, cur);
    });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}
