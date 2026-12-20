import { describe, expect, it } from "vitest";
import { decodeOutboundImage, imageFileError, IMAGE_MAX_BYTES } from "../lib/outbound-image";

describe("WhatsApp image attachments", () => {
  it("accepts image sending formats and rejects other files", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) expect(imageFileError(type, 100)).toBeNull();
    expect(imageFileError("application/pdf", 100)).not.toBeNull();
  });
  it("rejects oversized files", () => {
    expect(imageFileError("image/png", IMAGE_MAX_BYTES)).toBeNull();
    expect(imageFileError("image/png", IMAGE_MAX_BYTES + 1)).not.toBeNull();
  });
  it("checks actual file signature instead of trusting the declared type", () => {
    const png = "data:image/png;base64,iVBORw0KGgo=";
    expect(decodeOutboundImage(png).mime).toBe("image/png");
    expect(() => decodeOutboundImage("data:image/png;base64,aGVsbG8=")).toThrow();
    expect(() => decodeOutboundImage("https://example.com/a.png")).toThrow();
  });
});