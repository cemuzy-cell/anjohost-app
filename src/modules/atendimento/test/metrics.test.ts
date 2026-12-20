import { describe, expect, it } from "vitest";
import { attendances, businessMs, responseTurns, type MetricMessage } from "@/modules/atendimento/lib/metrics";

const MIN = 60_000;
// São Paulo is UTC-3: 10:00 local = 13:00Z.
const sp = (day: string, time: string) => `${day}T${time}:00-03:00`;

describe("business hours 08–22", () => {
  it("counts a wait fully inside the day", () => {
    expect(businessMs(sp("2026-10-29", "10:00"), sp("2026-10-29", "10:20"))).toBe(20 * MIN);
  });
  it("ignores the night: 21:50 to 08:10 next day is 20 minutes", () => {
    expect(businessMs(sp("2026-10-29", "21:50"), sp("2026-10-30", "08:10"))).toBe(20 * MIN);
  });
  it("a message at 23:00 answered at 07:30 waited nothing", () => {
    expect(businessMs(sp("2026-10-29", "23:00"), sp("2026-10-30", "07:30"))).toBe(0);
  });
  it("a full day counts 14 hours", () => {
    expect(businessMs(sp("2026-10-29", "00:00"), sp("2026-10-30", "00:00"))).toBe(14 * 60 * MIN);
  });
});

let n = 0;
const msg = (direction: "in" | "out", at: string, extra: Partial<MetricMessage> = {}): MetricMessage => ({
  id: `m${++n}`,
  conversation_id: "c1",
  direction,
  sent_via: direction === "in" ? "guesty" : "app",
  sent_by: direction === "out" ? "ana" : null,
  created_at: at,
  ...extra,
});

describe("time until reply", () => {
  it("measures from the first unanswered guest message to the first human reply", () => {
    const turns = responseTurns([
      msg("in", sp("2026-10-29", "10:00")),
      msg("in", sp("2026-10-29", "10:05")),
      msg("out", sp("2026-10-29", "10:30")),
    ]);
    expect(turns).toHaveLength(1);
    expect(turns[0]!.waitMs).toBe(30 * MIN);
    expect(turns[0]!.responderId).toBe("ana");
  });
  it("automatic messages don't count as a reply", () => {
    const turns = responseTurns([
      msg("in", sp("2026-10-29", "10:00")),
      msg("out", sp("2026-10-29", "10:01"), { sent_via: "automatico", sent_by: null }),
      msg("out", sp("2026-10-29", "10:45")),
    ]);
    expect(turns[0]!.waitMs).toBe(45 * MIN);
  });
  it("a guest still waiting shows as pending", () => {
    const turns = responseTurns([msg("in", sp("2026-10-29", "10:00"))]);
    expect(turns[0]!.repliedAt).toBeNull();
  });
});

describe("TMA", () => {
  it("runs from the guest's first message to resolved, business hours only", () => {
    const list = attendances(
      [msg("in", sp("2026-10-29", "21:00")), msg("out", sp("2026-10-29", "21:10"))],
      [{ conversation_id: "c1", kind: "resolveu", actor_id: "ana", created_at: sp("2026-10-30", "09:00") }],
    );
    expect(list).toHaveLength(1);
    expect(list[0]!.durationMs).toBe(2 * 60 * MIN);
    expect(list[0]!.resolverId).toBe("ana");
  });
});
