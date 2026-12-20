import { describe, expect, it } from "vitest";
import { canEditDemand, demandChanges } from "./demand-edit";

describe("editing an open demand", () => {
  it("any demand not finalized can be changed", () => {
    expect(canEditDemand("aberta")).toBe(true);
    expect(canEditDemand("em_andamento")).toBe(true);
    expect(canEditDemand("pendente")).toBe(true);
    expect(canEditDemand("finalizada")).toBe(false);
  });

  it("lists only the fields that changed", () => {
    expect(
      demandChanges(
        { title: "Chuveiro", priority: "media", description: "" },
        { title: "Chuveiro frio", priority: "alta", description: null },
      ),
    ).toEqual(["título", "prioridade"]);
  });

  it("same time written differently is not a change", () => {
    expect(
      demandChanges({ access_at: "2026-10-25T17:30:00+00:00" }, { access_at: "2026-10-25T17:30:00.000Z" }),
    ).toEqual([]);
  });

  it("picking another apartment is reported once", () => {
    expect(
      demandChanges({ listing_id: "a", property: "Urca 01" }, { listing_id: "b", property: "Leme 06" }),
    ).toEqual(["apartamento"]);
  });
});
