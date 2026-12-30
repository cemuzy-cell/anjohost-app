// Mensagens do Airbnb e da Booking que chegam pela Channex (app "Channex Messages & Reviews" instalado
// em cada imovel da Channex). Somente servidor. Cada conversa da Channex vira uma conversa do Atendimento
// (source = "channex"); responder pelo app manda a mensagem de volta pela Channex para o canal.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { channex, ChannexError } from "@/modules/reservas/lib/channex.server";

const db = () => supabaseAdmin as unknown as SupabaseClient;
const MAX_CONVERSAS_POR_RODADA = 12; // o Worker tem limite de chamadas por requisicao

type Rel = { data?: { id?: string } | null };
type Thread = {
  id: string;
  attributes: { title?: string | null; provider?: string | null; updated_at?: string | null; last_message_received_at?: string | null; is_closed?: boolean };
  relationships?: { booking?: Rel; property?: Rel };
};
type Msg = { id: string; attributes: { message?: string | null; sender?: string | null; inserted_at?: string; attachments?: unknown[] } };

export type ResultadoMensagens = { imoveis: number; semApp: number; conversas: number; atualizadas: number; pendentes: boolean };

function canalDoProvider(p?: string | null): "airbnb" | "booking" | "pms_outros" {
  const s = (p ?? "").toLowerCase();
  if (s.includes("airbnb")) return "airbnb";
  if (s.includes("booking")) return "booking";
  return "pms_outros";
}

function direcao(sender?: string | null): "in" | "out" | "note" {
  if (sender === "guest") return "in";
  if (sender === "system") return "note";
  return "out";
}

async function imoveisChannex() {
  const { data, error } = await db()
    .from("ch_listings")
    .select("channex_property_id, cliente_id")
    .not("channex_property_id", "is", null);
  if (error) throw new Error(error.message);
  const m = new Map<string, string | null>();
  for (const r of (data ?? []) as { channex_property_id: string; cliente_id: string | null }[]) {
    if (!m.has(r.channex_property_id)) m.set(r.channex_property_id, r.cliente_id);
  }
  return m;
}

/** Le as conversas da Channex de todos os imoveis conectados e grava o que mudou. */
export async function syncChannexMensagens(): Promise<ResultadoMensagens> {
  const imoveis = await imoveisChannex();
  const res: ResultadoMensagens = { imoveis: imoveis.size, semApp: 0, conversas: 0, atualizadas: 0, pendentes: false };
  const todas: { t: Thread; cliente: string | null }[] = [];
  for (const [prop, cliente] of imoveis) {
    try {
      const r = await channex<{ data: Thread[] }>("GET", `/message_threads?filter[property_id]=${prop}&pagination[limit]=100&pagination[page]=1`);
      for (const t of r.data ?? []) todas.push({ t, cliente });
    } catch (e) {
      if (e instanceof ChannexError && (e.status === 403 || e.status === 404)) res.semApp++;
      else throw e;
    }
  }
  res.conversas = todas.length;
  if (!todas.length) return res;

  const ids = todas.map((x) => x.t.id);
  const { data: ex } = await db().from("conversations").select("external_id, external_updated_at").eq("source", "channex").in("external_id", ids);
  const visto = new Map(((ex ?? []) as { external_id: string; external_updated_at: string | null }[]).map((r) => [r.external_id, r.external_updated_at]));
  const mudou = todas
    .filter(({ t }) => {
      const prev = visto.get(t.id);
      const at = t.attributes.updated_at ?? t.attributes.last_message_received_at;
      return !prev || !at || new Date(prev).getTime() < new Date(at).getTime();
    })
    .sort((a, b) => String(b.t.attributes.updated_at ?? "").localeCompare(String(a.t.attributes.updated_at ?? "")));
  const lote = mudou.slice(0, MAX_CONVERSAS_POR_RODADA);
  res.pendentes = mudou.length > lote.length;
  if (!lote.length) return res;

  // dados da reserva (imovel, datas, codigo) numa consulta so
  const bookingIds = lote.map(({ t }) => t.relationships?.booking?.data?.id).filter(Boolean) as string[];
  const reservas = new Map<string, { check_in: string; check_out: string; anuncio: string | null; codigo: string | null }>();
  if (bookingIds.length) {
    const { data: bs } = await db()
      .from("ch_bookings")
      .select("channex_booking_id, check_in, check_out, ota_code, ch_listings(name, short_name)")
      .in("channex_booking_id", bookingIds);
    for (const b of (bs ?? []) as unknown as { channex_booking_id: string; check_in: string; check_out: string; ota_code: string | null; ch_listings: { name: string; short_name: string | null } | null }[]) {
      if (reservas.has(b.channex_booking_id)) continue;
      const codigo = b.ota_code ?? null;
      reservas.set(b.channex_booking_id, { check_in: b.check_in, check_out: b.check_out, anuncio: b.ch_listings?.short_name || b.ch_listings?.name || null, codigo });
    }
  }

  for (const { t, cliente } of lote) {
    const r = await channex<{ data: Msg[] }>("GET", `/message_threads/${t.id}/messages?pagination[limit]=100&pagination[page]=1`);
    const msgs = (r.data ?? [])
      .map((m) => {
        const anexos = Array.isArray(m.attributes.attachments) ? m.attributes.attachments.length : 0;
        const texto = (m.attributes.message ?? "").trim() || (anexos ? `[${anexos} anexo(s) no canal]` : "");
        return {
          id: `chx:${m.id}`,
          direction: direcao(m.attributes.sender),
          body: texto,
          sender: m.attributes.sender === "guest" ? (t.attributes.title ?? "Hóspede") : m.attributes.sender === "system" ? "Canal" : "Anfitrião",
          created_at: m.attributes.inserted_at ?? new Date().toISOString(),
        };
      })
      .filter((m) => m.body)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const bid = t.relationships?.booking?.data?.id;
    const rv = bid ? reservas.get(bid) : undefined;
    const { error } = await db().rpc("ingest_channex_thread", {
      p_cliente: cliente,
      p_conv: {
        external_id: t.id,
        channel: canalDoProvider(t.attributes.provider),
        contact_name: t.attributes.title ?? "Hóspede",
        listing_name: rv?.anuncio ?? "",
        reservation_code: rv?.codigo ?? "",
        check_in: rv?.check_in ?? "",
        check_out: rv?.check_out ?? "",
        updated_at: t.attributes.updated_at ?? t.attributes.last_message_received_at ?? "",
      },
      p_msgs: msgs,
    });
    if (error) throw new Error(error.message);
    res.atualizadas++;
  }
  return res;
}

/** Envia a resposta do atendente para a conversa na Channex (que repassa ao Airbnb/Booking). */
export async function enviarMensagemChannex(threadId: string, texto: string): Promise<string | null> {
  const r = await channex<{ data?: { id?: string } }>("POST", `/message_threads/${threadId}/messages`, { message: { message: texto } });
  return r.data?.id ?? null;
}

/** Aviso de mensagem nova por webhook, um por imovel da Channex (se ja existir, nao cria outro). */
export async function garantirWebhookMensagens(appUrl: string) {
  const imoveis = await imoveisChannex();
  const url = `${appUrl.replace(/\/$/, "")}/api/atendimento/channex`;
  let criados = 0;
  for (const prop of imoveis.keys()) {
    const ex = await channex<{ data: { attributes: { callback_url: string; event_mask: string } }[] }>("GET", `/webhooks?filter[property_id]=${prop}`).catch(() => ({ data: [] as { attributes: { callback_url: string; event_mask: string } }[] }));
    if (ex.data.some((w) => w.attributes?.callback_url === url)) continue;
    await channex("POST", "/webhooks", {
      webhook: { property_id: prop, callback_url: url, event_mask: "message", is_active: true, send_data: false, headers: {}, request_params: {} },
    });
    criados++;
  }
  return { imoveis: imoveis.size, criados };
}
