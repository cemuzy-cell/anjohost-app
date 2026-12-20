// Server-only WhatsApp Business helpers: sending through the connector gateway
// and processing stored webhook deliveries.
import { supabaseAdmin } from "@/modules/atendimento/integrations/supabase/client.server";
import { WHATSAPP_PROVIDER, channelInfo, type Channel } from "@/modules/atendimento/lib/channels";
import {
  zapiBody,
  zapiChatName,
  zapiIsGroup,
  zapiSenderName,
  zapiShouldIngest,
  zapiStatus,
  zapiTime,
  type ZapiPayload,
} from "@/modules/atendimento/lib/zapi-parse";
import { saveZapiMedia } from "@/modules/atendimento/lib/zapi-media.server";

type Admin = typeof supabaseAdmin;
export type WhatsAppLine = Extract<Channel, "whatsapp_hospede" | "whatsapp_proprietario">;

const GATEWAY_URL = "https://connector-gateway.lovable.dev/whatsapp";

/** Which linked WhatsApp connection serves each tab. */
export const WHATSAPP_LINE_SECRETS: Record<WhatsAppLine, string> = {
  whatsapp_hospede: "WHATSAPP_API_KEY",
  whatsapp_proprietario: "WHATSAPP_API_KEY_1",
};

export function lineKey(line: WhatsAppLine): string | undefined {
  return process.env[WHATSAPP_LINE_SECRETS[line]];
}

export function configuredLines(): Array<{ line: WhatsAppLine; key: string }> {
  return (Object.keys(WHATSAPP_LINE_SECRETS) as WhatsAppLine[])
    .map((line) => ({ line, key: lineKey(line) ?? "" }))
    .filter((l) => l.key);
}

export async function sendWhatsAppText(
  line: WhatsAppLine,
  to: string,
  body: string,
): Promise<{ id: string } | { error: string }> {
  if (WHATSAPP_PROVIDER[line] === "zapi") {
    const { sendZapiText, zapiConfigured } = await import("@/modules/atendimento/lib/zapi.server");
    if (!zapiConfigured(line)) return { error: `O ${channelInfo(line).label} (Z-API) ainda não foi conectado` };
    return sendZapiText(line, to, body);
  }
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const key = lineKey(line);
  if (!lovableKey) return { error: "Configuração do servidor incompleta (LOVABLE_API_KEY)" };
  if (!key) return { error: "Este número de WhatsApp ainda não foi conectado" };
  const res = await fetch(`${GATEWAY_URL}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: to.replace(/\D/g, ""),
      type: "text",
      text: { body },
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`WhatsApp send failed [${res.status}]: ${text}`);
    let msg = text.slice(0, 300);
    try {
      const j = JSON.parse(text) as { error?: { message?: string } };
      if (j.error?.message) msg = j.error.message;
    } catch {
      /* keep raw */
    }
    return { error: `WhatsApp recusou o envio (${res.status}): ${msg}` };
  }
  const json = JSON.parse(text) as { messages?: Array<{ id: string }> };
  const id = json.messages?.[0]?.id;
  if (!id) return { error: "WhatsApp não devolveu o identificador da mensagem" };
  return { id };
}

// ---------- Webhook processing ----------

export class AwaitingOutboundError extends Error {
  constructor(id: string) {
    super(`awaiting_outbound:${id}`);
  }
}

type WaValue = {
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
  messages?: Array<WaMessage>;
  message_echoes?: Array<WaMessage & { to?: string }>;
  statuses?: Array<{
    id: string;
    status: string;
    timestamp?: string;
    recipient_id?: string;
    errors?: Array<{ code?: number; title?: string; message?: string }>;
  }>;
};

type WaMessage = {
  id: string;
  from?: string;
  to?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  reaction?: { emoji?: string };
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  image?: { id?: string; caption?: string };
  video?: { id?: string; caption?: string };
  audio?: { id?: string };
  document?: { id?: string; caption?: string; filename?: string };
  sticker?: { id?: string };
};

type WebhookRow = {
  id: string;
  event: string;
  line: string | null;
  payload: unknown;
};

function valueOf(payload: unknown): WaValue {
  const p = payload as { entry?: Array<{ changes?: Array<{ value?: WaValue }> }> };
  return p?.entry?.[0]?.changes?.[0]?.value ?? {};
}

export function statusRefId(payload: unknown): string | null {
  return valueOf(payload).statuses?.[0]?.id ?? null;
}

const MEDIA_LABEL: Record<string, string> = {
  image: "📷 Foto",
  video: "🎬 Vídeo",
  audio: "🎤 Áudio",
  document: "📄 Documento",
  sticker: "Figurinha",
};

function describe(m: WaMessage): { body: string; mediaType: string; mediaId: string } {
  const t = m.type ?? "text";
  if (t === "text") return { body: m.text?.body ?? "", mediaType: "", mediaId: "" };
  if (t === "button") return { body: m.button?.text ?? "", mediaType: "", mediaId: "" };
  if (t === "interactive")
    return {
      body: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "",
      mediaType: "",
      mediaId: "",
    };
  if (t === "reaction") return { body: `Reagiu ${m.reaction?.emoji ?? ""}`, mediaType: "", mediaId: "" };
  if (t === "location")
    return {
      body: `📍 ${m.location?.name ?? m.location?.address ?? `${m.location?.latitude}, ${m.location?.longitude}`}`,
      mediaType: "",
      mediaId: "",
    };
  const media = (m as Record<string, unknown>)[t] as
    | { id?: string; caption?: string; filename?: string }
    | undefined;
  if (media) {
    const caption = media.caption ?? media.filename ?? "";
    return {
      body: [MEDIA_LABEL[t] ?? t, caption].filter(Boolean).join(" · "),
      mediaType: t,
      mediaId: media.id ?? "",
    };
  }
  return { body: `[${t}]`, mediaType: "", mediaId: "" };
}

function tsFromUnix(ts?: string): string {
  const n = Number(ts);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : new Date().toISOString();
}

async function ingest(
  admin: Admin,
  line: WhatsAppLine,
  phone: string,
  contactName: string,
  m: WaMessage,
  direction: "in" | "out",
) {
  const d = describe(m);
  const { error } = await admin.rpc("ingest_message", {
    p_source: "whatsapp",
    p_channel: line,
    p_conv_external_id: `${line}:${phone}`,
    p_contact_name: contactName,
    p_contact_phone: phone,
    p_msg_external_id: m.id,
    p_direction: direction,
    p_body: d.body,
    p_sender_name: direction === "in" ? contactName : "Celular (WhatsApp Business)",
    p_sent_via: direction === "in" ? "whatsapp" : "celular",
    p_status: direction === "out" ? "sent" : "",
    p_media_type: d.mediaType,
    p_media_id: d.mediaId,
    p_created_at: tsFromUnix(m.timestamp),
    p_mark_unread: direction === "in",
  });
  if (error) throw new Error(`ingest_message: ${error.message}`);
}

/** Apply one stored delivery. Idempotent: replays are safe. */
export async function processWebhookRow(admin: Admin, row: WebhookRow): Promise<void> {
  const line = row.line as WhatsAppLine | null;
  const value = valueOf(row.payload);

  if (row.event === "whatsapp.message") {
    if (!line) throw new Error("Linha de WhatsApp desconhecida");
    const contacts = value.contacts ?? [];
    for (const m of value.messages ?? []) {
      const phone = m.from ?? "";
      const name =
        contacts.find((c) => c.wa_id === phone)?.profile?.name ?? contacts[0]?.profile?.name ?? phone;
      await ingest(admin, line, phone, name, m, "in");
    }
    return;
  }

  if (row.event === "whatsapp.smb_message_echoes") {
    if (!line) throw new Error("Linha de WhatsApp desconhecida");
    for (const m of value.message_echoes ?? []) {
      const phone = m.to ?? "";
      await ingest(admin, line, phone, "", m, "out");
    }
    return;
  }

  if (row.event === "whatsapp.status") {
    for (const st of value.statuses ?? []) {
      const err = st.errors?.map((e) => [e.title, e.message].filter(Boolean).join(": ")).join("; ");
      const { data, error } = await admin.rpc("apply_message_status", {
        p_external_id: st.id,
        p_status: st.status,
        p_ts: tsFromUnix(st.timestamp),
        p_error: err ?? "",
      });
      if (error) throw new Error(`apply_message_status: ${error.message}`);
      if (!data) throw new AwaitingOutboundError(st.id);
    }
    return;
  }

  // ---- Z-API (each Z-API tab; the webhook stores which one in row.line) ----
  if (row.event === "zapi.message" || row.event === "zapi.sent_by_me") {
    if (!line) throw new Error("Linha de WhatsApp desconhecida");
    const p = row.payload as ZapiPayload;
    if (!zapiShouldIngest(p)) return;
    const incoming = row.event === "zapi.message";
    const phone = p.phone ?? "";
    const group = zapiIsGroup(p);
    const convExternalId = `${line}:${phone}`;
    const d = zapiBody(p);
    const { error } = await admin.rpc("ingest_message", {
      p_source: "whatsapp",
      p_channel: line,
      p_conv_external_id: convExternalId,
      p_contact_name: zapiChatName(p),
      p_contact_phone: phone,
      p_msg_external_id: p.messageId!,
      p_direction: incoming ? "in" : "out",
      p_body: d.body,
      p_sender_name: incoming ? zapiSenderName(p) : "Celular (WhatsApp)",
      p_sent_via: incoming ? "whatsapp" : "celular",
      p_status: incoming ? "" : "sent",
      p_media_type: d.mediaType,
      p_media_id: "",
      p_created_at: zapiTime(p.momment),
      p_mark_unread: incoming,
    });
    if (error) throw new Error(`ingest_message: ${error.message}`);
    if (d.mediaType) await saveZapiMedia(admin, line, p);
    if (group) {
      const { error: gErr } = await admin
        .from("conversations")
        .update({ is_group: true })
        .eq("source", "whatsapp")
        .eq("external_id", convExternalId)
        .eq("is_group", false);
      if (gErr) throw new Error(`mark group: ${gErr.message}`);
    }
    return;
  }

  if (row.event === "zapi.status") {
    const p = row.payload as ZapiPayload;
    const status = zapiStatus(p.status);
    if (!status) return;
    let missing: string | null = null;
    for (const id of p.ids ?? []) {
      const { data, error } = await admin.rpc("apply_message_status", {
        p_external_id: id,
        p_status: status,
        p_ts: zapiTime(p.momment),
        p_error: "",
      });
      if (error) throw new Error(`apply_message_status: ${error.message}`);
      if (!data) missing = id;
    }
    if (missing) throw new AwaitingOutboundError(missing);
    return;
  }

  // Other events (history, contacts, account updates, templates) are stored and acknowledged.
}

function backoffMs(attempts: number) {
  return Math.min(2 ** attempts * 5_000, 60 * 60_000);
}

/** Process one stored row and persist its outcome. Returns true when completed. */
export async function runStoredRow(admin: Admin, row: WebhookRow & { attempts: number }) {
  try {
    await processWebhookRow(admin, row);
    const { error } = await admin
      .from("whatsapp_webhook_events")
      .update({ processed_at: new Date().toISOString(), processing_error: null })
      .eq("id", row.id);
    if (error) throw new Error(error.message);
    return { done: true as const };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const attempts = row.attempts + 1;
    await admin
      .from("whatsapp_webhook_events")
      .update({
        processing_error: message,
        attempts,
        next_attempt_at: new Date(Date.now() + backoffMs(attempts)).toISOString(),
      })
      .eq("id", row.id);
    return { done: false as const, awaiting: e instanceof AwaitingOutboundError, message };
  }
}

/** Retry a few due pending rows; rows move to the back of the queue after each attempt. */
export async function recoverPending(admin: Admin, excludeId?: string, limit = 5) {
  let q = admin
    .from("whatsapp_webhook_events")
    .select("id, event, line, payload, attempts")
    .is("processed_at", null)
    .lte("next_attempt_at", new Date().toISOString())
    .lt("attempts", 30)
    .order("next_attempt_at", { ascending: true })
    .limit(limit);
  if (excludeId) q = q.neq("id", excludeId);
  const { data, error } = await q;
  if (error) {
    console.error("recoverPending:", error.message);
    return;
  }
  for (const row of data ?? []) await runStoredRow(admin, row);
}

/** After saving an outbound message, apply status callbacks that arrived before it. */
export async function reconcileStatuses(admin: Admin, messageId: string) {
  const { data } = await admin
    .from("whatsapp_webhook_events")
    .select("id, event, line, payload, attempts")
    .is("processed_at", null)
    .eq("ref_id", messageId);
  for (const row of data ?? []) await runStoredRow(admin, row);
}
