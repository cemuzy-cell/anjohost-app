import { describe, expect, it } from "vitest";
import { effectiveMarkups, nightlyRate } from "./nightly-rates";
describe("Guesty future accommodation rates", () => {
  it("applies Airbnb markup without adding cleaning or channel fees", () => {
    expect(nightlyRate(184, { amount: 22, units: "PERCENTAGE" })).toBe(224.48);
  });
  it("applies Booking markup without adding cleaning or channel fees", () => {
    expect(nightlyRate(184, { amount: 30, units: "PERCENTAGE" })).toBe(239.2);
  });
  it("keeps apartment overrides instead of account defaults", () => {
    const markups = effectiveMarkups({ useAccountMarkups: false, markups: { airbnb2: { amount: 5, units: "PERCENTAGE" } } }, { airbnb2: { amount: 22, units: "PERCENTAGE" } });
    expect(nightlyRate(200, markups["airbnb2"])).toBe(210);
  });
  it("inherits general markups only when configured", () => {
    expect(nightlyRate(200, effectiveMarkups({ useAccountMarkups: true }, { bookingCom: { amount: 30, units: "PERCENTAGE" } })["bookingCom"])).toBe(260);
  });
  it("does not invent missing prices or markups", () => {
    expect(nightlyRate(184, undefined)).toBeNull();
    expect(nightlyRate(null, { amount: 22, units: "PERCENTAGE" })).toBeNull();
  });
});