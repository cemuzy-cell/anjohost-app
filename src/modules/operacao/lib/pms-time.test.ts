import { describe, expect, it } from "vitest";
import { pmsLocalToIso } from "./pms.server";

describe("PMS check-in time", () => {
  it("reads PMS's 15:00 as 15:00 in Rio (18:00 UTC)", () => {
    expect(pmsLocalToIso("2026-10-24T15:00:00.000Z")).toBe("2026-10-24T18:00:00.000Z");
  });
});
