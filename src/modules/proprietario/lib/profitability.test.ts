import { describe, expect, it } from "vitest";
import { monthSummary, type Cost, type Reservation } from "./finance";
import { profitability } from "./profitability";

const res: Reservation = {
  id: "r1", property_id: "p1", guest_name: "Ana", check_in: "2026-03-10", check_out: "2026-03-15",
  total_value: 1200, override_value: null, override_note: null, status: "booked", stays_id: null, channel: "Airbnb",
  base_value: 10000, channel_fee: 200,
};
const cost = (kind: string, amount: number): Cost => ({ id: kind, property_id: "p1", month: "2026-03-01", kind, category: "x", amount });
const march = new Date(2026, 2, 1);
const sum = monthSummary(march, [res], [cost("fixed", 1000), cost("variable", 500), cost("exceptional", 500)], 20);

describe("owner monthly profitability", () => {
  it("net = revenue − administration − fixed − variable − exceptional costs", () => {
    const p = profitability(sum, 0, 0);
    expect(p.payout).toBe(8000);
    expect(p.costs).toBe(2000);
    expect(p.net).toBe(6000);
  });
  it("margin is the share of revenue left after commission and costs", () => {
    expect(profitability(sum, 0, 0).margin).toBe(0.6);
  });
  it("monthly yield is net ÷ sale value, yearly yield is 12× monthly", () => {
    const p = profitability(sum, 1_200_000, 0);
    expect(p.yieldMonth).toBe(0.005);
    expect(p.yieldYear).toBeCloseTo(0.06);
  });
  it("compares with traditional rent and with the previous month", () => {
    const prev = monthSummary(new Date(2026, 1, 1), [], [], 20);
    const p = profitability(sum, 0, 4000, prev);
    expect(p.vsRent).toBe(2000);
    expect(p.vsRentPct).toBe(0.5);
    expect(p.vsPrev).toBe(6000);
  });
  it("no revenue or no sale value gives no ratio instead of a fake 0%", () => {
    const empty = monthSummary(march, [], [], 20);
    const p = profitability(empty, 0, 0);
    expect(p.margin).toBeNull();
    expect(p.yieldMonth).toBeNull();
    expect(p.vsRent).toBeNull();
  });
});
