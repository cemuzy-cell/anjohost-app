import { describe, expect, it } from "vitest";
import { canOwnerReport, currentMonth, suggestProperties } from "@/modules/atendimento/lib/owner-report-rules";
import { monthSummary, type Reservation } from "@/modules/atendimento/lib/owner-report/finance";

const props = [
  { id: "a", name: "Centro 09 - SD 01", owners: ["Amalia Maria Campos Cobianchi"] },
  { id: "b", name: "Lapa 20 - NSF 01", owners: ["Uelbio Bezerra"] },
  { id: "c", name: "Centro 12", owners: ["Amalia Maria Campos Cobianchi", "João"] },
  { id: "d", name: "104", owners: [] },
];

describe("owner monthly report", () => {
  it("only appears in WhatsApp Proprietário conversations", () => {
    expect(canOwnerReport("whatsapp_proprietario")).toBe(true);
    expect(canOwnerReport("whatsapp_hospede")).toBe(false);
    expect(canOwnerReport("airbnb")).toBe(false);
  });

  it("suggests the apartment named in the WhatsApp contact", () => {
    expect(suggestProperties("Lapa 20 -Elber de Jesus", null, props)).toEqual(["b"]);
  });

  it("suggests every apartment of the owner, even with a shorter name", () => {
    expect(suggestProperties("Amália Cobianchi", null, props)).toEqual(["a", "c"]);
  });

  it("puts the named apartment first, then the owner's other apartments", () => {
    expect(suggestProperties("Amália -Centro 12", null, props)[0]).toBe("c");
  });

  it("does not match plain numbers like 104 by themselves", () => {
    expect(suggestProperties("Ana 104", null, props)).toEqual([]);
  });

  it("suggests nothing when the owner is unknown", () => {
    expect(suggestProperties("Fulano", null, props)).toEqual([]);
  });

  it("defaults to the current month in São Paulo time", () => {
    // 31/10 at 23:30 in São Paulo is already 01/11 in UTC
    expect(currentMonth(Date.parse("2026-11-01T02:30:00Z"))).toBe("2026-10");
  });
});

describe("values follow the owner panel rules", () => {
  const res = (over: Partial<Reservation>): Reservation => ({
    id: "r",
    property_id: "a",
    guest_name: "Ana",
    check_in: "2026-10-30",
    check_out: "2026-11-02",
    total_value: 1000,
    override_value: null,
    override_note: null,
    status: "confirmed",
    canal_id: null,
    channel: "Airbnb",
    ...over,
  });

  it("Airbnb counts in the check-in month", () => {
    expect(monthSummary(new Date(2026, 9, 1), [res({})], [], 20).gross).toBeGreaterThan(0);
    expect(monthSummary(new Date(2026, 10, 1), [res({})], [], 20).gross).toBe(0);
  });

  it("Booking counts in the check-out month", () => {
    const b = res({ channel: "Booking.com" });
    expect(monthSummary(new Date(2026, 9, 1), [b], [], 20).gross).toBe(0);
    expect(monthSummary(new Date(2026, 10, 1), [b], [], 20).gross).toBeGreaterThan(0);
  });
});
