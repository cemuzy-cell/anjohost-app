import { APP_URL } from "@/lib/app-url";
// Server-only Z-API client. Each Z-API tab has its own instance:
//   WhatsApp Proprietário: ZAPI_INSTANCE_ID, ZAPI_INSTANCE_TOKEN
//   WhatsApp Hóspede:      ZAPI_HOSPEDE_INSTANCE_ID, ZAPI_HOSPEDE_INSTANCE_TOKEN
// ZAPI_CLIENT_TOKEN is the account security token (ZAPI_HOSPEDE_CLIENT_TOKEN overrides it for the
// hóspede number if it lives in another Z-API account); ZAPI_WEBHOOK_SECRET protects our webhook address.
import { ZAPI_DEFAULT_LINE, ZAPI_LINES, zapiLineSlug, type WhatsAppChannel } from "@/modules/atendimento/lib/channels";

export const PUBLISHED_URL = `${APP_URL}/atendimento`;

const PREFIX: Record<"proprietario" | "hospede", string> = { proprietario: "ZAPI_", hospede: "ZAPI_HOSPEDE_" };

function cfg(line: WhatsAppChannel) {
  const pre = PREFIX[zapiLineSlug(line)];
  const id = process.env[`${pre}INSTANCE_ID`]?.trim();
  const token = process.env[`${pre}INSTANCE_TOKEN`]?.trim();
  const client = (process.env[`${pre}CLIENT_TOKEN`] ?? process.env["ZAPI_CLIENT_TOKEN"])?.trim();
  if (!id || !token) return null;
  return { base: `https://api.z-api.io/instances/${id}/token/${token}`, client, id };
}

export function zapiConfigured(line: WhatsAppChannel): boolean {
  return cfg(line) !== null;
}

/** Which tab a Z-API instance id belongs to (null when it is none of ours). */
export function zapiLineOfInstance(instanceId: string): WhatsAppChannel | null {
  return ZAPI_LINES.find((l) => cfg(l)?.id === instanceId) ?? null;
}

async function call(line: WhatsAppChannel, method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  const c = cfg(line);
  if (!c) return { ok: false as const, status: 0, error: "A Z-API ainda não foi configurada" };
  const headers: Record<string, string> = { Accept: "application/json" };
  if (c.client) headers["Client-Token"] = c.client;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${c.base}/${path}`, {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "Error";
    // Never let the instance id/token (part of the URL) reach logs or the screen.
    const detail = (e instanceof Error ? e.message : String(e)).split(c.base).join("[z-api]");
    console.error(`Z-API ${method} ${path} threw ${name}: ${detail}`);
    const why = name === "TimeoutError" ? "demorou mais de 15 segundos" : `falha de conexão: ${detail.slice(0, 120)}`;
    return { ok: false as const, status: 0, error: `A Z-API não respondeu (${why}). Tente de novo.` };
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  if (!res.ok) {
    console.error(`Z-API ${path} failed [${res.status}]: ${text.slice(0, 300)}`);
    const msg = (json?.["error"] ?? json?.["message"] ?? text.slice(0, 200)) as string;
    return { ok: false as const, status: res.status, error: `Z-API recusou (${res.status}): ${msg}` };
  }
  return { ok: true as const, status: res.status, json: json ?? {} };
}

export async function sendZapiText(
  line: WhatsAppChannel,
  phone: string,
  message: string,
): Promise<{ id: string } | { error: string }> {
  // Plain numbers are sent as digits only; group ids ("…-group") and WhatsApp ids ("…@lid") as they are.
  const to = /^[+\d\s().-]+$/.test(phone) ? phone.replace(/\D/g, "") : phone.trim();
  if (!to) return { error: "Contato sem número de WhatsApp" };
  const r = await call(line, "POST", "send-text", { phone: to, message });
  if (!r.ok) return { error: r.error };
  const id = (r.json["messageId"] ?? r.json["id"]) as string | undefined;
  if (!id) return { error: "A Z-API não devolveu o identificador da mensagem" };
  return { id };
}

export async function sendZapiImage(line: WhatsAppChannel, phone: string, image: string, caption: string) {
  const to = /^[+\d\s().-]+$/.test(phone) ? phone.replace(/\D/g, "") : phone.trim();
  if (!to) return { error: "Contato sem número de WhatsApp" };
  const r = await call(line, "POST", "send-image", { phone: to, image, caption });
  if (!r.ok) return { error: r.error };
  const id = r.json["messageId"] ?? r.json["id"];
  if (typeof id !== "string" || !id) return { error: "A Z-API não devolveu o identificador da imagem" };
  return { id };
}

/** Asks Z-API whether a number has WhatsApp; returns WhatsApp's own form of it (e.g. with/without the extra 9) and its @lid id. */
export async function zapiPhoneExists(
  line: WhatsAppChannel,
  digits: string,
): Promise<{ exists: false } | { exists: true; phone: string; lid: string | null } | { error: string }> {
  const r = await call(line, "GET", `phone-exists/${encodeURIComponent(digits)}`);
  if (!r.ok) return { error: r.error };
  if (r.json["exists"] !== true) return { exists: false };
  const phone = typeof r.json["phone"] === "string" && r.json["phone"] ? (r.json["phone"] as string) : digits;
  const lid = typeof r.json["lid"] === "string" && r.json["lid"] ? (r.json["lid"] as string) : null;
  return { exists: true, phone, lid };
}

export async function zapiConnectionStatus(
  line: WhatsAppChannel,
): Promise<{ configured: boolean; connected: boolean; error?: string }> {
  if (!zapiConfigured(line)) return { configured: false, connected: false };
  const r = await call(line, "GET", "status");
  if (!r.ok) return { configured: true, connected: false, error: r.error };
  return { configured: true, connected: Boolean(r.json["connected"]) };
}

/** Points every Z-API webhook (received, sent by me, status) at the published app. */
export async function zapiPointWebhooks(line: WhatsAppChannel): Promise<{ ok: true } | { ok: false; error: string }> {
  const secret = process.env["ZAPI_WEBHOOK_SECRET"];
  if (!secret) return { ok: false, error: "Falta a chave interna do webhook (ZAPI_WEBHOOK_SECRET)" };
  const lineParam = line === ZAPI_DEFAULT_LINE ? "" : `&line=${zapiLineSlug(line)}`;
  const url = `${APP_URL}/api/atendimento/public/zapi/webhook?key=${encodeURIComponent(secret)}${lineParam}`;
  const r = await call(line, "PUT", "update-every-webhooks", { value: url, notifySentByMe: true });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** QR code to link the phone (WhatsApp invalidates it every ~20s, so the screen asks again). */
export async function zapiQrCode(
  line: WhatsAppChannel,
): Promise<{ connected: true } | { image: string } | { error: string }> {
  const st = await zapiConnectionStatus(line);
  if (!st.configured) return { error: "A Z-API ainda não foi configurada" };
  if (st.connected) return { connected: true };
  const r = await call(line, "GET", "qr-code/image");
  if (!r.ok) return { error: r.error };
  if (r.json["connected"] === true) return { connected: true };
  const v = r.json["value"];
  if (typeof v !== "string" || !v) return { error: "A Z-API não devolveu o QR code. Tente de novo." };
  return { image: v.startsWith("data:") ? v : `data:image/png;base64,${v}` };
}
