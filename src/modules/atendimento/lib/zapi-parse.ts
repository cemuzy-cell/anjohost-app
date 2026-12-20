// Pure parsing of Z-API webhook deliveries (WhatsApp Hóspede runs on Z-API, not Meta's official API).
// Covered by src/test/zapi-parse.test.ts.

type Media = {
  caption?: string;
  fileName?: string;
  title?: string;
  mimeType?: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  documentUrl?: string;
  stickerUrl?: string;
};
export type ZapiPayload = {
  type?: string;
  instanceId?: string;
  messageId?: string;
  phone?: string;
  fromMe?: boolean;
  fromApi?: boolean;
  isGroup?: boolean;
  isNewsletter?: boolean;
  isStatusReply?: boolean;
  isEdit?: boolean;
  momment?: number;
  senderName?: string;
  chatName?: string;
  participantPhone?: string;
  status?: string;
  ids?: string[];
  text?: { message?: string };
  image?: Media;
  video?: Media;
  audio?: Media;
  document?: Media;
  sticker?: Media;
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  reaction?: { value?: string };
  contact?: { displayName?: string };
  buttonsResponseMessage?: { message?: string };
  listResponseMessage?: { message?: string; title?: string };
  buttonReply?: { message?: string };
};

export type ZapiEventName = "zapi.message" | "zapi.sent_by_me" | "zapi.status" | "zapi.other";

const kind = (p: ZapiPayload) => (p.type ?? "").toLowerCase();

export function zapiEventName(p: ZapiPayload): ZapiEventName {
  const t = kind(p);
  if (t === "receivedcallback") return p.fromMe ? "zapi.sent_by_me" : "zapi.message";
  if (t === "messagestatuscallback") return "zapi.status";
  return "zapi.other";
}

/** Z-API sends no delivery id, so one is derived from the content: a resend of the same event dedupes. */
export function zapiDeliveryId(p: ZapiPayload): string | null {
  const ev = zapiEventName(p);
  if (ev === "zapi.status") {
    const ids = (p.ids ?? []).filter(Boolean);
    return ids.length ? `zapi:st:${p.status ?? ""}:${ids.join(",")}`.slice(0, 500) : null;
  }
  if (ev === "zapi.message" || ev === "zapi.sent_by_me") {
    if (!p.messageId) return null;
    return `zapi:msg:${p.messageId}${p.isEdit ? `:edit:${p.momment ?? ""}` : ""}`;
  }
  return `zapi:other:${kind(p) || "unknown"}:${p.momment ?? Date.now()}`;
}

export function zapiIsGroup(p: ZapiPayload): boolean {
  const phone = p.phone ?? "";
  return Boolean(p.isGroup) || phone.endsWith("-group") || phone.includes("@g.us");
}

/** Individual chats and groups go to the inbox; channels, status replies and our own API sends are skipped. */
export function zapiShouldIngest(p: ZapiPayload): boolean {
  const ev = zapiEventName(p);
  if (ev !== "zapi.message" && ev !== "zapi.sent_by_me") return false;
  if (p.isNewsletter || p.isStatusReply) return false;
  if (ev === "zapi.sent_by_me" && p.fromApi) return false; // already recorded by the app when sent
  const phone = p.phone ?? "";
  if (!phone || phone.includes("broadcast") || phone.includes("newsletter")) return false;
  return Boolean(p.messageId);
}

/** Who wrote an incoming message: in a group the participant, otherwise the contact. */
export function zapiSenderName(p: ZapiPayload): string {
  if (zapiIsGroup(p)) return p.senderName || (p.participantPhone ? `+${p.participantPhone}` : "Participante");
  return p.senderName || p.chatName || p.phone || "";
}

/** Conversation title: the group name for groups, the contact name otherwise. */
export function zapiChatName(p: ZapiPayload): string {
  if (zapiIsGroup(p)) return p.chatName || "Grupo";
  return p.fromMe ? (p.chatName ?? "") : p.senderName || p.chatName || p.phone || "";
}

export function zapiBody(p: ZapiPayload): { body: string; mediaType: string } {
  if (p.text?.message != null) return { body: p.text.message, mediaType: "" };
  const withCaption = (label: string, m?: Media) =>
    [label, m?.caption || m?.fileName || m?.title || ""].filter(Boolean).join(" · ");
  if (p.image) return { body: withCaption("📷 Foto", p.image), mediaType: "image" };
  if (p.video) return { body: withCaption("🎬 Vídeo", p.video), mediaType: "video" };
  if (p.audio) return { body: "🎤 Áudio", mediaType: "audio" };
  if (p.document) return { body: withCaption("📄 Documento", p.document), mediaType: "document" };
  if (p.sticker) return { body: "Figurinha", mediaType: "sticker" };
  if (p.location) {
    const l = p.location;
    return { body: `📍 ${l.name || l.address || `${l.latitude}, ${l.longitude}`}`, mediaType: "" };
  }
  if (p.reaction) return { body: `Reagiu ${p.reaction.value ?? ""}`.trim(), mediaType: "" };
  if (p.contact) return { body: `👤 Contato: ${p.contact.displayName ?? ""}`.trim(), mediaType: "" };
  const reply = p.buttonsResponseMessage?.message ?? p.listResponseMessage?.message ?? p.buttonReply?.message;
  if (reply) return { body: reply, mediaType: "" };
  return { body: "[mensagem]", mediaType: "" };
}

export type ZapiMedia = { kind: "image" | "video" | "audio" | "document" | "sticker"; url: string; mime: string; name: string };

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/3gpp": "3gp",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "application/pdf": "pdf",
};

/** The file attached to a Z-API message (photo, video, audio, document, sticker), if any. */
export function zapiMedia(p: ZapiPayload): ZapiMedia | null {
  const pick = (kind: ZapiMedia["kind"], m: Media | undefined, url: string | undefined): ZapiMedia | null =>
    m && url && /^https?:\/\//.test(url)
      ? { kind, url, mime: (m.mimeType ?? "").split(";")[0]?.trim() ?? "", name: m.fileName || m.title || "" }
      : null;
  return (
    pick("image", p.image, p.image?.imageUrl) ??
    pick("video", p.video, p.video?.videoUrl) ??
    pick("audio", p.audio, p.audio?.audioUrl) ??
    pick("document", p.document, p.document?.documentUrl) ??
    pick("sticker", p.sticker, p.sticker?.stickerUrl)
  );
}

const MEDIA_LABELS = ["📷 Foto", "🎬 Vídeo", "🎤 Áudio", "📄 Documento", "Figurinha"];

/** The caption typed with a file, without the "📷 Foto ·" label (the file itself is shown instead). */
export function mediaCaption(body: string | null | undefined, fileName?: string | null): string {
  let text = (body ?? "").trim();
  const label = MEDIA_LABELS.find((l) => text.startsWith(l));
  if (label) text = text.slice(label.length).replace(/^\s*·\s*/, "").trim();
  return fileName && text === fileName ? "" : text;
}

/** Where a copied file lives in the private whatsapp-media bucket. */
export function zapiMediaPath(line: string, messageId: string, media: ZapiMedia): string {
  const fromName = media.name.includes(".") ? media.name.split(".").pop()!.toLowerCase() : "";
  const fromUrl = ((media.url.split("?")[0] ?? "").split(".").pop() ?? "").toLowerCase();
  const ext = MIME_EXT[media.mime] || (/^[a-z0-9]{2,5}$/.test(fromName) ? fromName : "") || (/^[a-z0-9]{2,5}$/.test(fromUrl) ? fromUrl : "") || "bin";
  const safeId = messageId.replace(/[^A-Za-z0-9_-]/g, "_");
  return `zapi/${line}/${safeId}.${ext}`;
}

/** Z-API status → app delivery status. READ_BY_ME (we read their message) is not a delivery status. */
export function zapiStatus(s: string | undefined): "sent" | "delivered" | "read" | null {
  switch ((s ?? "").toUpperCase()) {
    case "SENT":
      return "sent";
    case "RECEIVED":
      return "delivered";
    case "READ":
    case "PLAYED":
      return "read";
    default:
      return null;
  }
}

export function zapiTime(momment: number | undefined): string {
  return typeof momment === "number" && momment > 0 ? new Date(momment).toISOString() : new Date().toISOString();
}
