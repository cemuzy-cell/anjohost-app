// Copies WhatsApp photos, videos, audios and documents from Z-API's temporary links into the
// private whatsapp-media bucket, so they keep showing in the chat after Z-API deletes them.
import type { SupabaseClient } from "@supabase/supabase-js";
import { zapiMedia, zapiMediaPath, type ZapiPayload } from "./zapi-parse";

export const MEDIA_BUCKET = "whatsapp-media";
const MAX_BYTES = 45 * 1024 * 1024;

/** Store the message's file and point the message at it. Falls back to Z-API's own link if copying fails. */
export async function saveZapiMedia(admin: SupabaseClient, line: string, p: ZapiPayload): Promise<void> {
  const media = zapiMedia(p);
  if (!media || !p.messageId) return;
  const path = zapiMediaPath(line, p.messageId, media);
  let stored = "";
  let mime = media.mime;
  try {
    const res = await fetch(media.url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`download ${res.status}`);
    const len = Number(res.headers.get("content-length") ?? "0");
    if (len > MAX_BYTES) throw new Error("arquivo grande demais");
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) throw new Error("arquivo grande demais");
    mime = mime || (res.headers.get("content-type") ?? "").split(";")[0]?.trim() || "application/octet-stream";
    const { error } = await admin.storage.from(MEDIA_BUCKET).upload(path, buf, { contentType: mime, upsert: true });
    if (error) throw new Error(error.message);
    stored = path;
  } catch (e) {
    console.error("[zapi-media] copy failed", p.messageId, e instanceof Error ? e.message : e);
  }
  const { error } = await admin.rpc("set_message_media", {
    p_external_id: p.messageId,
    p_media_id: stored || media.url,
    p_mime: mime,
    p_name: media.name,
  });
  if (error) throw new Error(`set_message_media: ${error.message}`);
}
