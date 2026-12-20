// Pure, client-safe rules shared by the inbox UI and the server.

export type Channel =
  | "airbnb"
  | "booking"
  | "guesty_outros"
  | "whatsapp_hospede"
  | "whatsapp_proprietario";

export type ChannelInfo = {
  id: Channel;
  label: string;
  short: string;
  source: "guesty" | "whatsapp";
};

export const CHANNELS: ChannelInfo[] = [
  { id: "airbnb", label: "Airbnb", short: "Airbnb", source: "guesty" },
  { id: "booking", label: "Booking", short: "Booking", source: "guesty" },
  { id: "whatsapp_hospede", label: "WhatsApp Hóspede", short: "Hóspede", source: "whatsapp" },
  {
    id: "whatsapp_proprietario",
    label: "WhatsApp Proprietário",
    short: "Proprietário",
    source: "whatsapp",
  },
  { id: "guesty_outros", label: "Outros (Guesty)", short: "Outros", source: "guesty" },
];

export function isChannel(value: string): value is Channel {
  return CHANNELS.some((c) => c.id === value);
}

export function channelInfo(id: Channel): ChannelInfo {
  return CHANNELS.find((c) => c.id === id) ?? CHANNELS[0]!;
}

/** Decide the tab of a Guesty conversation from its integration platform or post modules. */
export function classifyGuestyChannel(
  platform: string | null | undefined,
  moduleTypes: string[] = [],
): Channel {
  const hints = [platform ?? "", ...moduleTypes].map((s) => s.toLowerCase());
  if (hints.some((h) => h.includes("airbnb"))) return "airbnb";
  if (hints.some((h) => h.includes("booking"))) return "booking";
  return "guesty_outros";
}

/** Guesty send-message module type for a reply in this channel. */
export function guestyReplyModule(channel: Channel, lastGuestModule?: string | null): string {
  const allowed = ["sms", "email", "whatsapp", "airbnb2", "platform"];
  if (lastGuestModule && allowed.includes(lastGuestModule)) return lastGuestModule;
  if (channel === "airbnb") return "airbnb2";
  return "platform";
}

/**
 * Who may reply: anyone when the conversation is free (they take it on send),
 * only the assignee when someone already took it.
 * Returns null when allowed, otherwise the reason shown to the attendant.
 */
export function replyBlockReason(
  assignedTo: string | null | undefined,
  userId: string,
  assigneeName?: string | null,
): string | null {
  if (!assignedTo || assignedTo === userId) return null;
  return `Esta conversa está com ${assigneeName || "outro atendente"}. Assuma a conversa para responder.`;
}

export const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000;

export type WhatsAppChannel = Extract<Channel, `whatsapp_${string}`>;

/** Tabs served by a Z-API number (QR code), each with its own Z-API instance. */
export const ZAPI_LINES: WhatsAppChannel[] = ["whatsapp_proprietario", "whatsapp_hospede"];

/** The first Z-API number; its webhook address carries no line parameter. */
export const ZAPI_DEFAULT_LINE: WhatsAppChannel = "whatsapp_proprietario";

const providerOf = (c: WhatsAppChannel): "zapi" | "meta" => (ZAPI_LINES.includes(c) ? "zapi" : "meta");

/** Short id used in the webhook address and secret names for each WhatsApp tab. */
export function zapiLineSlug(line: WhatsAppChannel): "proprietario" | "hospede" {
  return line === "whatsapp_hospede" ? "hospede" : "proprietario";
}

/** Reads the webhook's ?line= value; no value means the first Z-API number. */
export function zapiLineFromSlug(slug: string | null | undefined): WhatsAppChannel | null {
  if (!slug || slug === "proprietario") return ZAPI_DEFAULT_LINE;
  if (slug === "hospede") return "whatsapp_hospede";
  return null;
}

/** How each WhatsApp tab is connected: Z-API tabs by QR code, others through Meta's official API. */
export const WHATSAPP_PROVIDER: Record<WhatsAppChannel, "zapi" | "meta"> = {
  whatsapp_hospede: providerOf("whatsapp_hospede"),
  whatsapp_proprietario: providerOf("whatsapp_proprietario"),
};

/** The 24h reply window is a rule of Meta's official API only; Z-API numbers can always reply. */
export function whatsappWindowApplies(channel: Channel): boolean {
  return channel === "whatsapp_hospede" || channel === "whatsapp_proprietario"
    ? WHATSAPP_PROVIDER[channel] === "meta"
    : false;
}

/** WhatsApp only allows free-form replies within 24h of the guest's last message. */
export function isWhatsAppWindowOpen(lastInboundAt: string | null | undefined, now = Date.now()) {
  if (!lastInboundAt) return false;
  return now - new Date(lastInboundAt).getTime() < WHATSAPP_WINDOW_MS;
}

const STATUS_RANK: Record<string, number> = {
  accepted: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

/** Delivery status never goes backwards (an old "sent" never overwrites "read"). */
export function nextDeliveryStatus(current: string | null | undefined, incoming: string) {
  const cur = current ? (STATUS_RANK[current] ?? -1) : -1;
  const inc = STATUS_RANK[incoming] ?? -1;
  return inc > cur ? incoming : (current ?? incoming);
}

/** New conversations can be started only on Z-API numbers (Meta's official API would need an approved template). */
export function canStartWhatsAppConversation(channel: Channel): channel is WhatsAppChannel {
  return (channel === "whatsapp_hospede" || channel === "whatsapp_proprietario") && WHATSAPP_PROVIDER[channel] === "zapi";
}

/**
 * Turns what the attendant typed into WhatsApp digits: Brazilian numbers may be typed without 55
 * (DDD + number, with or without a leading 0); foreign numbers need their country code (+).
 * Returns null when it cannot be a phone number.
 */
export function normalizeWhatsAppNumber(input: string): string | null {
  const raw = input.trim();
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return d.length >= 8 && d.length <= 15 ? d : null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.startsWith("55") && d.length !== 12 && d.length !== 13) return null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}
