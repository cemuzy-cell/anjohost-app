import { describe, expect, it } from "vitest";
import { formatPhone, normalizeGuestPhone, pickGuestPhone, whatsAppLink } from "./phone";

describe("guest phone from Guesty", () => {
  it("keeps the country code and stores +digits", () => {
    expect(normalizeGuestPhone("5521987654321")).toBe("+5521987654321");
    expect(normalizeGuestPhone("+34 666 123 453")).toBe("+34666123453");
  });

  it("drops empty or too-short values", () => {
    expect(normalizeGuestPhone("")).toBeNull();
    expect(normalizeGuestPhone("12345")).toBeNull();
    expect(normalizeGuestPhone(null)).toBeNull();
  });

  it("uses guest.phone first, then the phones list", () => {
    expect(pickGuestPhone("", ["5511912345678"])).toBe("+5511912345678");
    expect(pickGuestPhone("5521987654321", ["5511912345678"])).toBe("+5521987654321");
    expect(pickGuestPhone(undefined, [])).toBeNull();
  });

  it("shows Brazilian numbers formatted and opens WhatsApp with digits only", () => {
    expect(formatPhone("+5521987654321")).toBe("+55 21 98765-4321");
    expect(formatPhone("+13065551207")).toBe("+13065551207");
    expect(whatsAppLink("+5521987654321")).toBe("https://wa.me/5521987654321");
  });
});
