import { describe, expect, it } from "vitest";
import { commissionsForMonth } from "./commissions";
import type { Reservation } from "./finance";

const p = { id: "p1", name: "Copa 15", admin_fee_pct: 20, retain_cleaning_fee: true };
const res = (o: Partial<Reservation> = {}): Reservation => ({
  id: Math.random().toString(), property_id: "p1", guest_name: "Ana", check_in: "2026-03-10", check_out: "2026-03-15",
  total_value: 1200, override_value: null, override_note: null, status: "booked", stays_id: null, channel: "Airbnb",
  base_value: 1000, channel_fee: 200, ...o,
});

describe("Anjo Host commissions for invoices", () => {
  it("applies the apartment's percentage on the reservation base", () => {
    const [row] = commissionsForMonth("2026-03", [p], [res()]);
    expect(row?.commission).toBe(200);
  });
  it("Airbnb counts in the check-in month, Booking in the check-out month", () => {
    const air = res({ check_in: "2026-03-30", check_out: "2026-04-02" });
    const bk = res({ channel: "Booking", check_in: "2026-03-30", check_out: "2026-04-02" });
    expect(commissionsForMonth("2026-03", [p], [air, bk])[0]?.reservations).toHaveLength(1);
    expect(commissionsForMonth("2026-04", [p], [air, bk])[0]?.reservations[0]?.r.channel).toBe("Booking");
  });
  it("ignores canceled reservations", () => {
    expect(commissionsForMonth("2026-03", [p], [res({ status: "canceled" })])).toHaveLength(0);
  });
  it("uses the corrected value when the master corrected it", () => {
    expect(commissionsForMonth("2026-03", [p], [res({ override_value: 500 })])[0]?.commission).toBe(100);
  });
  it("direct bookings count only the administration commission", () => {
    const [row] = commissionsForMonth("2026-03", [p], [res({ channel: "Direta (Guesty)", channel_fee: 100, base_value: 750 })]);
    expect(row?.commission).toBe(150);
  });
});
