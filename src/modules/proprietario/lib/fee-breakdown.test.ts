import { describe, expect, it } from "vitest";
import { channelKind, feeBreakdown } from "./fee-breakdown";
import type { Reservation } from "./finance";

const res = (o: Partial<Reservation> = {}): Reservation => ({
  id: "r1", property_id: "p1", guest_name: "Ana", check_in: "2026-03-10", check_out: "2026-03-15",
  total_value: 1000, override_value: null, override_note: null, status: "booked", stays_id: null, channel: "Booking (Guesty)",
  channel_fee: 150, cleaning_fee: 150, base_value: 700, ...o,
});

describe("reservation fee breakdown", () => {
  it("guest paid − channel fee − cleaning = base, then administration comes out", () => {
    const b = feeBreakdown(res(), true, 20);
    expect(b.base).toBe(700);
    expect(b.adjustment).toBe(0);
    expect(b.adminFee).toBe(140);
    expect(b.net).toBe(560);
    expect(b.channelFeePct).toBe(15);
  });
  it("when the cleaning fee is not retained, it stays in the base", () => {
    const b = feeBreakdown(res(), false, 20);
    expect(b.base).toBe(850);
    expect(b.cleaningDeducted).toBe(false);
    expect(b.adjustment).toBe(0);
  });
  it("a master correction replaces the base and the gap shows as an adjustment", () => {
    const b = feeBreakdown(res({ override_value: 600 }), true, 20);
    expect(b.corrected).toBe(true);
    expect(b.adjustment).toBe(-100);
    expect(b.net).toBe(480);
  });
  it("Guesty direct and site bookings are the Anjo Host channel", () => {
    expect(channelKind("Direta (Guesty)")).toBe("suhcasa");
    expect(channelKind("Direta (exportada Guesty)")).toBe("suhcasa");
    expect(channelKind("Direto (Stays)")).toBe("direct");
    expect(channelKind("API airbnb")).toBe("airbnb");
    expect(channelKind("Hoteis.com")).toBe("expedia");
  });
});

describe("cleaning fee larger than the reservation", () => {
  it("is not charged: the base is the payout", () => {
    const b = feeBreakdown(res({ total_value: 140, channel_fee: 14, cleaning_fee: 150, base_value: -24 }), true, 20);
    expect(b.cleaningWaived).toBe(true);
    expect(b.base).toBe(126);
    expect(b.adjustment).toBe(0);
  });
  it("a zero-value reservation stays at zero", () => {
    expect(feeBreakdown(res({ total_value: 0, channel_fee: 0, cleaning_fee: 150, base_value: -150 }), true, 20).base).toBe(0);
  });
  it("Stays rows with a positive stored base keep it", () => {
    expect(feeBreakdown(res({ total_value: 100, channel_fee: 10, cleaning_fee: 150, base_value: 800 }), true, 20).base).toBe(800);
  });
});
