import { describe, expect, it } from "vitest";
import { WHATSAPP_PROVIDER, ZAPI_LINES, whatsappWindowApplies, zapiLineFromSlug } from "@/modules/atendimento/lib/channels";
import {
  zapiBody,
  zapiMedia,
  zapiMediaPath,
  mediaCaption,
  zapiChatName,
  zapiDeliveryId,
  zapiEventName,
  zapiIsGroup,
  zapiSenderName,
  zapiShouldIngest,
  zapiStatus,
} from "@/modules/atendimento/lib/zapi-parse";

const guestMsg = {
  type: "ReceivedCallback",
  messageId: "ABC123",
  phone: "5521999998888",
  fromMe: false,
  isGroup: false,
  senderName: "Ana",
  text: { message: "Oi, a que horas é o check-in?" },
};

describe("Z-API deliveries", () => {
  it("an incoming message is imported", () => {
    expect(zapiEventName(guestMsg)).toBe("zapi.message");
    expect(zapiShouldIngest(guestMsg)).toBe(true);
    expect(zapiBody(guestMsg).body).toBe("Oi, a que horas é o check-in?");
  });
  it("group messages are imported, titled by the group and signed by the participant", () => {
    const g = { ...guestMsg, isGroup: true, phone: "120363019502650977-group", chatName: "Hóspedes Apto 98", senderName: "Bruno" };
    expect(zapiShouldIngest(g)).toBe(true);
    expect(zapiIsGroup(g)).toBe(true);
    expect(zapiChatName(g)).toBe("Hóspedes Apto 98");
    expect(zapiSenderName(g)).toBe("Bruno");
  });
  it("channel (newsletter) posts are not imported", () => {
    expect(zapiShouldIngest({ ...guestMsg, isNewsletter: true })).toBe(false);
  });
  it("a reply typed on the phone is imported as sent by the phone", () => {
    expect(zapiEventName({ ...guestMsg, fromMe: true })).toBe("zapi.sent_by_me");
    expect(zapiShouldIngest({ ...guestMsg, fromMe: true })).toBe(true);
  });
  it("a message the app itself sent is not imported twice", () => {
    expect(zapiShouldIngest({ ...guestMsg, fromMe: true, fromApi: true })).toBe(false);
  });
  it("the same message delivered twice gets the same id", () => {
    expect(zapiDeliveryId(guestMsg)).toBe(zapiDeliveryId({ ...guestMsg }));
  });
  it("delivery statuses map to sent / delivered / read", () => {
    expect(zapiStatus("SENT")).toBe("sent");
    expect(zapiStatus("RECEIVED")).toBe("delivered");
    expect(zapiStatus("READ")).toBe("read");
    expect(zapiStatus("READ_BY_ME")).toBeNull();
  });
});

describe("which tab each Z-API number serves", () => {
  it("both WhatsApp tabs use Z-API", () => {
    expect(ZAPI_LINES).toEqual(["whatsapp_proprietario", "whatsapp_hospede"]);
    expect(WHATSAPP_PROVIDER.whatsapp_proprietario).toBe("zapi");
    expect(WHATSAPP_PROVIDER.whatsapp_hospede).toBe("zapi");
  });
  it("webhook without line is WhatsApp Proprietário; line=hospede is WhatsApp Hóspede", () => {
    expect(zapiLineFromSlug(null)).toBe("whatsapp_proprietario");
    expect(zapiLineFromSlug("hospede")).toBe("whatsapp_hospede");
    expect(zapiLineFromSlug("outro")).toBeNull();
  });
});

describe("24h reply window", () => {
  it("does not apply to WhatsApp Proprietário (Z-API)", () => {
    expect(whatsappWindowApplies("whatsapp_proprietario")).toBe(false);
  });
  it("does not apply to WhatsApp Hóspede (Z-API)", () => {
    expect(whatsappWindowApplies("whatsapp_hospede")).toBe(false);
  });
});

describe("zapiMedia / mediaCaption", () => {
  const img = {
    type: "ReceivedCallback",
    messageId: "AC685AFE",
    image: { caption: "Deixei em cima da mesa", imageUrl: "https://f004.backblazeb2.com/x/abc.jpg", mimeType: "image/jpeg" },
  };
  it("picks the photo link and type", () => {
    expect(zapiMedia(img)).toEqual({ kind: "image", url: "https://f004.backblazeb2.com/x/abc.jpg", mime: "image/jpeg", name: "" });
  });
  it("picks a document with its file name", () => {
    const m = zapiMedia({ document: { documentUrl: "https://x/y.pdf", fileName: "Reconciliação.pdf", mimeType: "application/pdf" } });
    expect(m?.kind).toBe("document");
    expect(m?.name).toBe("Reconciliação.pdf");
  });
  it("audio with codec in mime keeps the bare type", () => {
    expect(zapiMedia({ audio: { audioUrl: "https://x/a.ogg", mimeType: "audio/ogg; codecs=opus" } })?.mime).toBe("audio/ogg");
  });
  it("text messages have no file", () => {
    expect(zapiMedia({ text: { message: "oi" } })).toBeNull();
  });
  it("stores under the tab and message id with the right extension", () => {
    expect(zapiMediaPath("whatsapp_hospede", "AC685AFE", zapiMedia(img)!)).toBe("zapi/whatsapp_hospede/AC685AFE.jpg");
  });
  it("caption drops the Foto label; document caption equal to the name is hidden", () => {
    expect(mediaCaption("📷 Foto · Deixei em cima da mesa")).toBe("Deixei em cima da mesa");
    expect(mediaCaption("📷 Foto")).toBe("");
    expect(mediaCaption("📄 Documento · Rec.pdf", "Rec.pdf")).toBe("");
  });
});
