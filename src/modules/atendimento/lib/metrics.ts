// Pure, client-safe service metrics (response time, TMA) counted only inside business hours.

/** SuhCasa service hours: every day 08:00–22:00, São Paulo time (UTC-3, no daylight saving). */
export const BUSINESS_HOURS = { startHour: 8, endHour: 22, utcOffsetHours: -3 };
export type BusinessHours = typeof BUSINESS_HOURS;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const toMs = (v: Date | string | number) => (typeof v === "number" ? v : new Date(v).getTime());

/** Milliseconds between start and end that fall inside business hours. */
export function businessMs(
  start: Date | string | number,
  end: Date | string | number,
  hours: BusinessHours = BUSINESS_HOURS,
): number {
  const s = toMs(start);
  const e = toMs(end);
  if (!(e > s)) return 0;
  const off = hours.utcOffsetHours * HOUR;
  let total = 0;
  // UTC instant of local midnight of the start day.
  for (let day = Math.floor((s + off) / DAY) * DAY - off; day < e; day += DAY) {
    const a = Math.max(s, day + hours.startHour * HOUR);
    const b = Math.min(e, day + hours.endHour * HOUR);
    if (b > a) total += b - a;
  }
  return total;
}

/** UTC instant of today's local midnight (São Paulo). */
export function startOfLocalDay(now = Date.now(), hours: BusinessHours = BUSINESS_HOURS) {
  const off = hours.utcOffsetHours * HOUR;
  return Math.floor((now + off) / DAY) * DAY - off;
}

export type MetricMessage = {
  id: string;
  conversation_id: string;
  direction: string;
  sent_via: string;
  sent_by: string | null;
  created_at: string;
};

export type MetricEvent = {
  conversation_id: string;
  kind: string;
  actor_id: string | null;
  created_at: string;
};

/** A reply from a person (in the app or straight in Guesty). Automatic messages don't count. */
export function isHumanReply(m: Pick<MetricMessage, "direction" | "sent_via">) {
  return m.direction === "out" && m.sent_via !== "automatico";
}

export type ResponseTurn = {
  conversationId: string;
  /** First guest message still without a reply. */
  askedAt: number;
  repliedAt: number | null;
  replyMessageId: string | null;
  responderId: string | null;
  responderVia: string | null;
  /** Business-hours wait until the reply (null while still waiting). */
  waitMs: number | null;
};

function byConversation<T extends { conversation_id: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const list = map.get(r.conversation_id);
    if (list) list.push(r);
    else map.set(r.conversation_id, [r]);
  }
  return map;
}

/**
 * Each time a guest writes and nobody has answered yet, a wait starts. Further guest messages
 * don't restart it; the first human reply ends it. Replies with no guest waiting are proactive.
 */
export function responseTurns(messages: MetricMessage[], hours = BUSINESS_HOURS): ResponseTurn[] {
  const turns: ResponseTurn[] = [];
  for (const [conversationId, list] of byConversation(messages)) {
    const sorted = [...list].sort((a, b) => toMs(a.created_at) - toMs(b.created_at));
    let open: ResponseTurn | null = null;
    for (const m of sorted) {
      const t = toMs(m.created_at);
      if (m.direction === "in") {
        if (!open) {
          open = {
            conversationId,
            askedAt: t,
            repliedAt: null,
            replyMessageId: null,
            responderId: null,
            responderVia: null,
            waitMs: null,
          };
        }
      } else if (open && isHumanReply(m)) {
        open.repliedAt = t;
        open.replyMessageId = m.id;
        open.responderId = m.sent_by;
        open.responderVia = m.sent_via;
        open.waitMs = businessMs(open.askedAt, t, hours);
        turns.push(open);
        open = null;
      }
    }
    if (open) turns.push(open);
  }
  return turns;
}

export type Attendance = {
  conversationId: string;
  startedAt: number;
  resolvedAt: number;
  resolverId: string | null;
  /** Business-hours duration from the guest's first message to "resolvida". */
  durationMs: number;
};

/**
 * TMA: an attendance starts with the first guest message after the last resolution and ends
 * when someone marks the conversation as resolved.
 */
export function attendances(
  messages: MetricMessage[],
  events: MetricEvent[],
  hours = BUSINESS_HOURS,
): Attendance[] {
  const out: Attendance[] = [];
  const msgs = byConversation(messages);
  const evs = byConversation(events.filter((e) => e.kind === "resolveu"));
  for (const [conversationId, resolves] of evs) {
    const timeline = [
      ...(msgs.get(conversationId) ?? [])
        .filter((m) => m.direction === "in")
        .map((m) => ({ t: toMs(m.created_at), kind: "in" as const, actor: null as string | null })),
      ...resolves.map((e) => ({ t: toMs(e.created_at), kind: "resolve" as const, actor: e.actor_id })),
    ].sort((a, b) => a.t - b.t || (a.kind === "in" ? -1 : 1));
    let startedAt: number | null = null;
    for (const item of timeline) {
      if (item.kind === "in") {
        startedAt ??= item.t;
      } else if (startedAt !== null) {
        out.push({
          conversationId,
          startedAt,
          resolvedAt: item.t,
          resolverId: item.actor,
          durationMs: businessMs(startedAt, item.t, hours),
        });
        startedAt = null;
      }
    }
  }
  return out;
}

export function average(values: number[]) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

export function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** "agora", "12 min", "2 h 05 min". */
export function formatDuration(ms: number | null | undefined) {
  if (ms == null) return "—";
  const min = Math.round(ms / 60_000);
  if (min < 1) return "< 1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}
