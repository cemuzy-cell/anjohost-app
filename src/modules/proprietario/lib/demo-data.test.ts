import { describe, expect, it } from "vitest";
import { demoData, demoProperties } from "./demo-data";
import { monthSummary } from "./finance";
import { feeBreakdown } from "./fee-breakdown";

describe("isolated investor demo", () => {
  it("provides three simulated apartments and a full year of expenses", () => {
    expect(demoProperties).toHaveLength(3);
    for (const p of demoProperties) {
      const data = demoData(p, 2026);
      expect(new Set(data.costs.filter(c => c.month.startsWith("2026")).map(c => c.month)).size).toBe(12);
      expect(data.reservations.every(r => r.property_id.startsWith("demo-"))).toBe(true);
    }
  });
  it("uses the shared financial rules and reconciles reservation deductions", () => {
    const p = demoProperties[0];
    if (!p) throw new Error("missing demo property");
    const { reservations, costs } = demoData(p, 2026);
    const s = monthSummary(new Date(2026, 10, 1), reservations, costs, p.adminPct);
    expect(s.net).toBeCloseTo(s.gross - s.adminFee - s.fixed - s.variable - s.exceptional, 2);
    const direct = reservations.find(r => r.channel === "Direta (Guesty)");
    if (!direct) throw new Error("missing direct reservation");
    expect(direct.channel_fee).toBeCloseTo(direct.total_value * 0.1, 2);
    const f = feeBreakdown(direct, true, 20);
    expect(f.net).toBeCloseTo(f.guestPaid - f.channelFee - f.cleaning - f.adminFee, 2);
  });
});