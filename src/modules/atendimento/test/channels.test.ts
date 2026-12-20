import { describe, expect, it } from "vitest";
import {
  classifyGuestyChannel,
  guestyReplyModule,
  isWhatsAppWindowOpen,
  nextDeliveryStatus,
  replyBlockReason,
} from "@/modules/atendimento/lib/channels";

describe("Guesty tab classification", () => {
  it("puts Airbnb conversations in the Airbnb tab", () => {
    expect(classifyGuestyChannel("airbnb2")).toBe("airbnb");
  });
  it("puts Booking.com conversations in the Booking tab", () => {
    expect(classifyGuestyChannel("bookingCom")).toBe("booking");
  });
  it("falls back to post modules when the platform is missing", () => {
    expect(classifyGuestyChannel(undefined, ["email", "airbnb2"])).toBe("airbnb");
  });
  it("sends other platforms to Outros", () => {
    expect(classifyGuestyChannel("manual", ["email"])).toBe("guesty_outros");
  });
});

describe("Guesty reply channel", () => {
  it("replies to Airbnb through airbnb2", () => {
    expect(guestyReplyModule("airbnb")).toBe("airbnb2");
  });
  it("replies to Booking through the platform", () => {
    expect(guestyReplyModule("booking")).toBe("platform");
  });
});

describe("Who can reply", () => {
  it("lets anyone reply to a free conversation", () => {
    expect(replyBlockReason(null, "ana")).toBeNull();
  });
  it("lets the assignee reply", () => {
    expect(replyBlockReason("ana", "ana")).toBeNull();
  });
  it("blocks others while someone holds the conversation", () => {
    expect(replyBlockReason("ana", "bruno", "Ana")).toContain("Ana");
  });
});

describe("WhatsApp 24h window", () => {
  const now = new Date("2026-10-30T12:00:00Z").getTime();
  it("is open 23h after the guest wrote", () => {
    expect(isWhatsAppWindowOpen("2026-10-29T13:00:00Z", now)).toBe(true);
  });
  it("is closed 25h after the guest wrote", () => {
    expect(isWhatsAppWindowOpen("2026-10-29T11:00:00Z", now)).toBe(false);
  });
});

describe("Delivery status", () => {
  it("never goes back from read to sent", () => {
    expect(nextDeliveryStatus("read", "sent")).toBe("read");
  });
  it("moves forward from sent to delivered", () => {
    expect(nextDeliveryStatus("sent", "delivered")).toBe("delivered");
  });
});

describe("Starting WhatsApp conversations", () => {
  it("allows starting on both Z-API numbers", async () => {
    const { canStartWhatsAppConversation } = await import("@/modules/atendimento/lib/channels");
    expect(canStartWhatsAppConversation("whatsapp_hospede")).toBe(true);
    expect(canStartWhatsAppConversation("whatsapp_proprietario")).toBe(true);
  });
  it("does not offer it on Airbnb or Booking", async () => {
    const { canStartWhatsAppConversation } = await import("@/modules/atendimento/lib/channels");
    expect(canStartWhatsAppConversation("airbnb")).toBe(false);
    expect(canStartWhatsAppConversation("booking")).toBe(false);
  });
  it("adds Brazil's 55 to a DDD + mobile number", async () => {
    const { normalizeWhatsAppNumber } = await import("@/modules/atendimento/lib/channels");
    expect(normalizeWhatsAppNumber("(21) 99553-6314")).toBe("5521995536314");
  });
  it("accepts a leading 0 before the DDD", async () => {
    const { normalizeWhatsAppNumber } = await import("@/modules/atendimento/lib/channels");
    expect(normalizeWhatsAppNumber("021 99553-6314")).toBe("5521995536314");
  });
  it("keeps a number already typed with 55", async () => {
    const { normalizeWhatsAppNumber } = await import("@/modules/atendimento/lib/channels");
    expect(normalizeWhatsAppNumber("+55 21 99553-6314")).toBe("5521995536314");
  });
  it("keeps foreign numbers typed with +", async () => {
    const { normalizeWhatsAppNumber } = await import("@/modules/atendimento/lib/channels");
    expect(normalizeWhatsAppNumber("+1 555 123 4567")).toBe("15551234567");
  });
  it("rejects numbers that are too short", async () => {
    const { normalizeWhatsAppNumber } = await import("@/modules/atendimento/lib/channels");
    expect(normalizeWhatsAppNumber("9955")).toBeNull();
  });
});
