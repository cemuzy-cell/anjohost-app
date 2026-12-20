import { describe, expect, it } from "vitest";
import { autoActions, compare, competenceMonth, guestyBase, looseKey, newPropertyName, planListings, type GuestyRes, type HubRes } from "./guesty-check";

const g = (o: Partial<GuestyRes> = {}): GuestyRes => ({
  id: "g1", code: "HM12345", listingId: "L1", listingName: "Apto", checkIn: "2026-03-10", checkOut: "2026-03-15",
  status: "confirmed", channel: "Airbnb", guest: "Ana", payout: 1000, totalPaid: 1200, hostPayout: 1000, cleaning: 150, channelFee: 200, ...o,
});
const h = (o: Partial<HubRes> = {}): HubRes => ({
  id: "00000000-0000-0000-0000-000000000001", property_id: "p", guest_name: "Ana", check_in: "2026-03-10", check_out: "2026-03-15",
  total_value: 1200, override_value: null, override_note: null, base_value: 850, channel_fee: 200, channel: "Airbnb", status: "booked", stays_id: null, guesty_id: null, ...o,
});
const retain = { retain_cleaning_fee: true, admin_fee_pct: 20 };

describe("guesty double check", () => {
  it("base removes channel fee and cleaning when the apartment retains cleaning", () => {
    expect(guestyBase({ payout: 1000, cleaning: 150 }, retain)).toBe(850);
  });
  it("base keeps cleaning when the apartment does not retain cleaning", () => {
    expect(guestyBase({ payout: 1000, cleaning: 150 }, { retain_cleaning_fee: false, admin_fee_pct: 20 })).toBe(1000);
  });
  it("owner stays are not compared", () => {
    expect(compare("p", retain, [g({ channel: "Proprietário" })], [], "2026-06-01")).toHaveLength(0);
  });
  it("Booking competence is the check-out month, Airbnb the check-in month", () => {
    expect(competenceMonth("Booking", "2026-03-30", "2026-04-02")).toBe("2026-04");
    expect(competenceMonth("Airbnb", "2026-03-30", "2026-04-02")).toBe("2026-03");
  });
  it("flags a missing reservation and computes commission on the base", () => {
    const [r] = compare("p", retain, [g()], [], "2026-06-01");
    expect(r?.kind).toBe("missing");
    expect(r?.commission).toBe(170);
  });
  it("matching value is ok, different value is flagged", () => {
    expect(compare("p", retain, [g()], [h()], "2026-06-01")[0]?.kind).toBe("ok");
    expect(compare("p", retain, [g()], [h({ base_value: 900 })], "2026-06-01")[0]?.kind).toBe("value");
  });
  it("past vs future uses today's date", () => {
    expect(compare("p", retain, [g()], [h()], "2026-06-01")[0]?.period).toBe("past");
    expect(compare("p", retain, [g()], [h()], "2026-01-01")[0]?.period).toBe("future");
  });
  it("canceled in Guesty but active in hub is flagged", () => {
    expect(compare("p", retain, [g({ status: "canceled" })], [h()], "2026-06-01")[0]?.kind).toBe("canceled");
  });
});

import { listingKey, matchListings } from "./guesty-check";
describe("guesty listing match", () => {
  it("matches Copa units to number-only listings, including recreated ones", () => {
    expect(listingKey("Copa 15 - CM 03")).toBe("copa:15");
    expect(listingKey("15")).toBe("copa:15");
    expect(listingKey("Leme 6")).toBe(listingKey("Leme 06"));
    const m = matchListings([{ id: "p", name: "Copa 158" }], [{ id: "a", name: "158" }, { id: "b", name: "158 Recriação" }, { id: "c", name: "15" }]);
    expect(m.get("p")).toEqual(["a", "b"]);
  });
});

import { applyBlock } from "./guesty-check";
describe("guesty safety", () => {
  it("an active Guesty reservation wins the hub row over a canceled twin with the same dates", () => {
    const rows = compare("p", retain, [g({ id: "c", status: "canceled", guest: "Miguel" }), g({ id: "a", guest: "Eduardo" })], [h({ guest_name: "Eduardo" })], "2026-06-01");
    expect(rows.find((r) => r.guesty?.id === "a")?.kind).toBe("ok");
    expect(rows.find((r) => r.guesty?.id === "c")).toBeUndefined();
  });
  it("never offers to cancel or re-date a Stays reservation", () => {
    const [r] = compare("p", retain, [g({ status: "canceled" })], [h({ stays_id: "s1" })], "2026-06-01");
    expect(applyBlock(r!)).not.toBeNull();
  });
});

import { suhcasaDirectFee } from "./guesty-check";
describe("Anjo Host as a channel on direct bookings", () => {
  it("direct and site reservations pay a 10% channel fee", () => {
    expect(suhcasaDirectFee("Direta", 1000)).toBe(100);
    expect(suhcasaDirectFee("Site", 1500)).toBe(150);
  });
  it("other channels do not pay the Anjo Host channel fee", () => {
    expect(suhcasaDirectFee("Airbnb", 1000)).toBe(0);
    expect(suhcasaDirectFee("Booking", 1000)).toBe(0);
  });
  it("commission is charged after the Anjo Host fee and cleaning", () => {
    const fee = suhcasaDirectFee("Direta", 1000);
    const [r] = compare("p", retain, [g({ channel: "Direta", payout: 1000 - fee, channelFee: fee })], [], "2026-06-01");
    expect(r?.guesty?.base).toBe(750);
    expect(r?.commission).toBe(150);
  });
});

describe("Guesty cleaning fee larger than the payout", () => {
  it("is not charged", async () => {
    const { guestyBase } = await import("./guesty-check");
    expect(guestyBase({ payout: 120, cleaning: 150 }, { retain_cleaning_fee: true, admin_fee_pct: 20 })).toBe(120);
    expect(guestyBase({ payout: 500, cleaning: 180 }, { retain_cleaning_fee: true, admin_fee_pct: 20 })).toBe(320);
  });
});

describe("automatic guesty sync", () => {
  const today = "2026-11-02";
  it("an exact-date reservation keeps its own row even when a nearby one is compared first", () => {
    const rafael = g({ id: "g-raf", code: "HMRAF01", guest: "Rafael", checkIn: "2026-11-14", checkOut: "2026-11-15" });
    const cris = g({ id: "g-cri", code: "BCCRI01", guest: "cristina", checkIn: "2026-11-15", checkOut: "2026-11-17", channel: "Booking" });
    const rows = compare("p", retain, [rafael, cris], [h({ guest_name: "cristina sandra", check_in: "2026-11-15", check_out: "2026-11-17", stays_id: "s1" })], today);
    expect(rows.find((r) => r.guesty?.id === "g-cri")?.kind).not.toBe("missing");
    expect(rows.find((r) => r.guesty?.id === "g-raf")?.kind).toBe("missing");
  });
  it("adds a missing reservation when the nights are free", () => {
    const rows = compare("p", retain, [g()], [], today);
    expect(autoActions(rows, []).map((a) => a.type)).toEqual(["insert"]);
  });
  it("does not add a missing reservation over nights already occupied", () => {
    const other = h({ id: "00000000-0000-0000-0000-000000000009", guest_name: "Outro", check_in: "2026-03-12", check_out: "2026-03-20", stays_id: "s9" });
    const rows = compare("p", retain, [g()], [], today);
    expect(autoActions(rows, [other])[0]?.type).toBe("skip");
  });
  it("Booking without channel fee is left for manual correction", () => {
    const rows = compare("p", retain, [g({ channel: "Booking", channelFee: 0 })], [], today);
    expect(autoActions(rows, [])[0]?.type).toBe("skip");
  });
  it("never changes a Stays reservation, even when Guesty canceled it", () => {
    const hub = [h({ stays_id: "s1", guesty_id: "g1" })];
    const rows = compare("p", retain, [g({ status: "canceled" })], hub, today);
    expect(autoActions(rows, hub)).toHaveLength(0);
  });
  it("cancels and updates rows that came from Guesty", () => {
    const owned = h({ guesty_id: "g1", channel: "Airbnb (Guesty)" });
    expect(autoActions(compare("p", retain, [g({ status: "canceled" })], [owned], today), [owned])[0]?.type).toBe("cancel");
    const changed = h({ guesty_id: "g1", channel: "Airbnb (Guesty)", base_value: 700 });
    expect(autoActions(compare("p", retain, [g()], [changed], today), [changed])[0]?.type).toBe("update");
  });
  it("does not update reservations the master imported from spreadsheets", () => {
    const manual = h({ guesty_id: "g1", channel: "Airbnb (exportada Guesty)", base_value: 700 });
    expect(autoActions(compare("p", retain, [g()], [manual], today), [manual])).toHaveLength(0);
  });
});

describe("guesty listings → apartments", () => {
  const L = (id: string, nickname: string, title: string, active = true) => ({ id, nickname, title, active });
  it("loose key reads area and number", () => {
    expect(looseKey("SUH Copacabana 187 Modern")).toBe("copa:187");
    expect(looseKey("Barra da Tijuca 02")).toBe("barra:2");
    expect(looseKey("131 - Recriação")).toBe("copa:131");
  });
  it("links a listing to the single apartment with the same number", () => {
    const plan = planListings([{ id: "p1", name: "Copa 196", guesty_listing_id: "old" }], [L("n1", "Copa 196", "SUH Copacabana 196 Charm")]);
    expect(plan.link).toEqual([{ property_id: "p1", ids: ["n1"] }]);
  });
  it("leaves it manual when nickname and title point to different apartments", () => {
    const plan = planListings([], [L("n1", "195", "SUH Copacabana 122 Magic apart")]);
    expect(plan.manual).toHaveLength(1);
    expect(plan.create).toHaveLength(0);
  });
  it("creates a new apartment only for active listings with no match", () => {
    const plan = planListings([], [L("n1", "198", "SUH Copacabana 198 Rio"), L("n2", "199", "SUH Copacabana 199", false)]);
    expect(plan.create.map((c) => c.key)).toEqual(["copa:198"]);
    expect(newPropertyName(plan.create[0]!.listings[0]!)).toEqual({ name: "Copa 198", neighborhood: "Copacabana" });
  });
  it("does not create a duplicate when an apartment of that neighborhood has no number yet", () => {
    const plan = planListings([{ id: "p1", name: "Laranjeiras", guesty_listing_id: null }], [L("n1", "Laranjeiras 01", "SUH Laranjeiras 01 Montain View")]);
    expect(plan.create).toHaveLength(0);
    expect(plan.manual).toHaveLength(1);
  });
});
