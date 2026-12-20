import { describe, expect, it } from "vitest";
import { isCheckinOpen, movePeriod, periodRange, summarizeCheckins, summarizeDemands } from "./reports";

describe("report periods", () => {
  it("day covers one day", () => {
    const r = periodRange("dia", new Date(2026, 9, 25, 13));
    expect(r.days).toHaveLength(1);
    expect(r.to.getTime() - r.from.getTime()).toBe(86_400_000);
  });

  it("week runs Monday to Sunday", () => {
    const r = periodRange("semana", new Date(2026, 9, 25)); // Sunday
    expect(r.from.getDay()).toBe(1);
    expect(r.from.getDate()).toBe(19);
    expect(r.days).toHaveLength(7);
  });

  it("month covers every day of the month", () => {
    const r = periodRange("mes", new Date(2026, 1, 10));
    expect(r.days).toHaveLength(28);
    expect(r.to.getMonth()).toBe(2);
  });

  it("moves by the period size", () => {
    expect(movePeriod("mes", new Date(2026, 0, 31), 1).getMonth()).toBe(1);
    expect(movePeriod("semana", new Date(2026, 9, 25), -1).getDate()).toBe(18);
  });
});

describe("check-in list", () => {
  it("completed and canceled check-ins leave the to-do list", () => {
    expect(isCheckinOpen("realizado")).toBe(false);
    expect(isCheckinOpen("cancelado")).toBe(false);
    expect(isCheckinOpen("previsto")).toBe(true);
    expect(isCheckinOpen("atrasado")).toBe(true);
    expect(isCheckinOpen("problema")).toBe(true);
  });
});

const ci = (day: number, status: "previsto" | "realizado" | "cancelado") => ({
  checkin_at: new Date(2026, 9, day, 15).toISOString(),
  status,
  in_person: false,
  docs_sent: false,
  code_received: false,
  assigned_to: null,
});

describe("summaries", () => {
  it("counts check-ins without canceled ones", () => {
    const { days } = periodRange("semana", new Date(2026, 9, 21));
    const s = summarizeCheckins([ci(20, "realizado"), ci(20, "previsto"), ci(21, "cancelado")], days);
    expect(s.total).toBe(2);
    expect(s.done).toBe(1);
    expect(s.canceled).toBe(1);
    expect(s.perDay.find((d) => d.day.getDate() === 20)).toMatchObject({ total: 2, done: 1 });
  });

  it("counts demands finalized in the period even if registered before", () => {
    const old = {
      id: "a",
      created_at: new Date(2026, 8, 1).toISOString(),
      finalized_at: new Date(2026, 9, 20, 10).toISOString(),
      finalized_by: "u1",
      status: "finalizada",
      category: "manutencao" as const,
      outcome: "atendida" as const,
    };
    const { days } = periodRange("semana", new Date(2026, 9, 21));
    const s = summarizeDemands([], [old], days);
    expect(s.created).toBe(0);
    expect(s.finalized).toBe(1);
    expect(s.byCategory.get("manutencao")).toEqual({ created: 0, finalized: 1 });
    expect(s.byFinisher).toEqual([{ id: "u1", count: 1 }]);
  });
});
