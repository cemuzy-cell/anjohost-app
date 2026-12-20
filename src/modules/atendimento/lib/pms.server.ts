// Server-only Pms Open API client + inbox sync.
import { supabaseAdmin } from "@/modules/atendimento/integrations/supabase/client.server";
import type { Json } from "@/modules/atendimento/integrations/supabase/types";
import { classifyPmsChannel, type Channel } from "@/modules/atendimento/lib/channels";

const BASE = "https://integracao-externa-desativada.invalid";
const TOKEN_KEY = "pms_token";
const SYNC_KEY = "pms_sync";
const SYNC_MIN_INTERVAL_MS = 20_000;

type Admin = typeof supabaseAdmin;

export class PmsError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

async function readState(admin: Admin, key: string): Promise<Record<string, unknown>> {
  const { data, error } = await admin
    .from("integration_state")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  if (error) throw new Error(`Falha ao ler estado (${key}): ${error.message}`);
  return (data?.value as Record<string, unknown>) ?? {};
}

async function writeState(admin: Admin, key: string, value: Record<string, unknown>) {
  const { error } = await admin
    .from("integration_state")
    .upsert({ key, value: value as Json, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Falha ao salvar estado (${key}): ${error.message}`);
}

/** Pms allows only a few token requests per day, so the token is cached in the database. */
async function getToken(admin: Admin, force = false): Promise<string> {
  const state = await readState(admin, TOKEN_KEY);
  const token = state["access_token"] as string | undefined;
  const expiresAt = Number(state["expires_at"] ?? 0);
  const obtainedAt = Number(state["obtained_at"] ?? 0);
  const fresh = token && expiresAt - Date.now() > 5 * 60_000;
  // Protect the daily quota: never request a new token more than once per 10 minutes.
  if (fresh && (!force || Date.now() - obtainedAt < 10 * 60_000)) return token;

  const clientId = process.env["PMS_CLIENT_ID"];
  const clientSecret = process.env["PMS_CLIENT_SECRET"];
  if (!clientId || !clientSecret) throw new PmsError("Credenciais do PMS não configuradas");

  const res = await fetch(`${BASE}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: "open-api",
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`PMS token failed [${res.status}]: ${text}`);
    throw new PmsError(
      res.status === 429
        ? "O PMS limitou novos acessos por hoje. Tente novamente mais tarde."
        : `O PMS recusou o acesso (${res.status}). Confira o Client ID e o Client Secret.`,
      res.status,
    );
  }
  const json = JSON.parse(text) as { access_token: string; expires_in: number };
  await writeState(admin, TOKEN_KEY, {
    access_token: json.access_token,
    expires_at: Date.now() + json.expires_in * 1000,
    obtained_at: Date.now(),
  });
  return json.access_token;
}

export async function pmsFetch<T>(
  admin: Admin,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const call = async (token: string) =>
    fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : null,
    });
  let res = await call(await getToken(admin));
  if (res.status === 401) res = await call(await getToken(admin, true));
  const text = await res.text();
  if (!res.ok) {
    console.error(`PMS ${path} failed [${res.status}]: ${text}`);
    throw new PmsError(`PMS respondeu ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

// ---------- Types (subset of Pms payloads) ----------
type PmsConversation = {
  _id: string;
  integration?: { platform?: string };
  lastUpdatedAt?: string;
  lastModifiedAt?: string;
  createdAt?: string;
  guest?: { fullName?: string; email?: string; phone?: string };
  meta?: {
    guestName?: string;
    guest?: { fullName?: string; email?: string; phone?: string };
    reservations?: Array<{
      confirmationCode?: string;
      checkIn?: string;
      checkOut?: string;
      listing?: { nickname?: string; title?: string };
    }>;
  };
};

type PmsPost = {
  _id?: string;
  id?: string;
  body?: string;
  type?: string;
  sentBy?: string;
  isAutomatic?: boolean;
  module?: { type?: string } | string;
  from?: { type?: string; fullName?: string } | string;
  createdAt?: string;
  sentAt?: string;
};

function moduleType(p: PmsPost): string {
  return (typeof p.module === "string" ? p.module : p.module?.type) ?? "";
}

function isFromGuest(p: PmsPost): boolean {
  const fromType = typeof p.from === "object" ? p.from?.type : undefined;
  return (
    p.type === "fromGuest" ||
    fromType === "guest" ||
    p.sentBy === "guest" ||
    fromType === "Guest"
  );
}

export function cleanBody(raw: string | undefined): string {
  if (!raw) return "";
  if (!/[<&]/.test(raw)) return raw.trim();
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div)>/gi, "\n")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function listConversations(admin: Admin): Promise<PmsConversation[]> {
  type ListResp = { data?: { conversations?: PmsConversation[] }; results?: PmsConversation[] };
  let resp: ListResp;
  try {
    resp = await pmsFetch<ListResp>(
      admin,
      "/v1/communication/conversations?limit=40&sort=-lastUpdatedAt",
    );
  } catch (e) {
    if (e instanceof PmsError && e.status === 400) {
      resp = await pmsFetch<ListResp>(admin, "/v1/communication/conversations?limit=40");
    } else throw e;
  }
  return resp.data?.conversations ?? resp.results ?? [];
}

async function listPosts(admin: Admin, conversationId: string): Promise<PmsPost[]> {
  type PostsResp = { data?: { posts?: PmsPost[] }; results?: PmsPost[] };
  const resp = await pmsFetch<PostsResp>(
    admin,
    `/v1/communication/conversations/${encodeURIComponent(conversationId)}/posts?limit=50`,
  );
  const posts = resp.data?.posts ?? resp.results ?? [];
  return [...posts].sort(
    (a, b) =>
      new Date(a.sentAt ?? a.createdAt ?? 0).getTime() -
      new Date(b.sentAt ?? b.createdAt ?? 0).getTime(),
  );
}

export type SyncResult = { skipped: boolean; conversations: number; updated: number };

export async function syncPms(admin: Admin, force = false): Promise<SyncResult> {
  const syncState = await readState(admin, SYNC_KEY);
  const lastStarted = Number(syncState["last_started_at"] ?? 0);
  if (!force && Date.now() - lastStarted < SYNC_MIN_INTERVAL_MS) {
    return { skipped: true, conversations: 0, updated: 0 };
  }
  await writeState(admin, SYNC_KEY, { ...syncState, last_started_at: Date.now() });

  const convs = await listConversations(admin);
  if (convs.length === 0) {
    await writeState(admin, SYNC_KEY, { last_started_at: Date.now(), last_ok_at: Date.now() });
    return { skipped: false, conversations: 0, updated: 0 };
  }

  const { data: existingRows, error: exErr } = await admin
    .from("conversations")
    .select("id, external_id, external_updated_at, channel")
    .eq("source", "pms")
    .in(
      "external_id",
      convs.map((c) => c._id),
    );
  if (exErr) throw new Error(exErr.message);
  const existing = new Map((existingRows ?? []).map((r) => [r.external_id, r]));

  let updated = 0;
  for (const conv of convs) {
    const updatedAt = conv.lastUpdatedAt ?? conv.lastModifiedAt ?? conv.createdAt ?? null;
    const prev = existing.get(conv._id);
    if (
      prev?.external_updated_at &&
      updatedAt &&
      new Date(prev.external_updated_at).getTime() >= new Date(updatedAt).getTime()
    ) {
      continue;
    }

    const posts = await listPosts(admin, conv._id);
    const modules = posts.map(moduleType);
    const channel: Channel =
      (prev?.channel as Channel | undefined) ??
      classifyPmsChannel(conv.integration?.platform, modules);
    const res = conv.meta?.reservations?.[0];
    const guest = conv.meta?.guest ?? conv.guest;
    const contactName = conv.meta?.guestName ?? guest?.fullName ?? guest?.email ?? "Hóspede";
    const lastGuestPost = [...posts].reverse().find(isFromGuest);

    const { error: upErr } = await admin.from("conversations").upsert(
      {
        source: "pms",
        external_id: conv._id,
        channel,
        contact_name: contactName,
        contact_email: guest?.email ?? null,
        contact_phone: guest?.phone ?? null,
        listing_name: res?.listing?.nickname ?? res?.listing?.title ?? null,
        reservation_code: res?.confirmationCode ?? null,
        check_in: res?.checkIn ?? null,
        check_out: res?.checkOut ?? null,
        reply_module: lastGuestPost ? moduleType(lastGuestPost) || null : null,
      },
      { onConflict: "source,external_id" },
    );
    if (upErr) throw new Error(upErr.message);

    for (const [i, p] of posts.entries()) {
      const mod = moduleType(p);
      if (mod === "log") continue;
      const postId = p._id ?? p.id;
      if (!postId) continue;
      const inbound = isFromGuest(p);
      const direction = mod === "note" ? "note" : inbound ? "in" : "out";
      const fromName =
        typeof p.from === "object" ? p.from?.fullName : typeof p.from === "string" ? p.from : undefined;
      const isLast = i === posts.length - 1;
      const { error: inErr } = await admin.rpc("ingest_message", {
        p_source: "pms",
        p_channel: channel,
        p_conv_external_id: conv._id,
        p_contact_name: contactName,
        p_contact_phone: guest?.phone ?? "",
        p_msg_external_id: `pms:${postId}`,
        p_direction: direction,
        p_body: cleanBody(p.body),
        p_sender_name: inbound ? contactName : (fromName ?? "PMS"),
        p_sent_via: inbound ? "pms" : p.isAutomatic ? "automatico" : "pms",
        p_status: "",
        p_media_type: "",
        p_media_id: "",
        p_created_at: p.sentAt ?? p.createdAt ?? new Date().toISOString(),
        p_mark_unread: Boolean(prev) || (isLast && inbound),
      });
      if (inErr) throw new Error(inErr.message);
    }

    if (updatedAt) {
      const { error } = await admin
        .from("conversations")
        .update({ external_updated_at: updatedAt })
        .eq("source", "pms")
        .eq("external_id", conv._id);
      if (error) throw new Error(error.message);
    }
    updated++;
  }

  await writeState(admin, SYNC_KEY, { last_started_at: Date.now(), last_ok_at: Date.now() });
  return { skipped: false, conversations: convs.length, updated };
}

export async function sendPmsMessage(
  admin: Admin,
  conversationExternalId: string,
  moduleTypeName: string,
  body: string,
): Promise<string | null> {
  type SendResp = { data?: { _id?: string; id?: string }; _id?: string; id?: string };
  const resp = await pmsFetch<SendResp>(
    admin,
    `/v1/communication/conversations/${encodeURIComponent(conversationExternalId)}/send-message`,
    { method: "POST", body: { module: { type: moduleTypeName }, body } },
  );
  return resp.data?._id ?? resp.data?.id ?? resp._id ?? resp.id ?? null;
}
