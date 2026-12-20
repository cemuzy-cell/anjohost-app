import { describe, expect, it } from "vitest";
import { guestyLocalToIso } from "./guesty.server";

describe("Guesty check-in time", () => {
  it("reads Guesty's 15:00 as 15:00 in Rio (18:00 UTC)", () => {
    expect(guestyLocalToIso("2026-10-24T15:00:00.000Z")).toBe("2026-10-24T18:00:00.000Z");
  });
});
