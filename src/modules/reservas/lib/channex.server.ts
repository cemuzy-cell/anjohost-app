// Integracao com a Channex (somente servidor). Chave em CHANNEX_API_KEY (Secret no Cloudflare).
// Regras da certificacao: so deltas, lotes numa chamada, <= 20 chamadas ARI/min, retry com backoff em 429/5xx.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addDays, todayKey } from "./dates";
import { estadiaMinima, opcoesOcupacao, semEntrada, semSaida, type RegraEstadia } from "./regras-reserva";

const BASE = () => (process.env["CHANNEX_BASE_URL"] || "https://staging.channex.io/api/v1").replace(/\/$/, "");
const db = () => supabaseAdmin as unknown as SupabaseClient;

export class ChannexError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

function apiKey(): string {
  const k = process.env["CHANNEX_API_KEY"];
  if (!k) throw new ChannexError("Chave da Channex (CHANNEX_API_KEY) não configurada no Cloudflare.");
  return k;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastAriCall = 0;
const ARI_SPACING_MS = 3_100; // 20 chamadas por minuto, com folga

type Json = Record<string, unknown>;

export async function channex<T = Json>(method: string, path: string, body?: unknown, opts: { ari?: boolean } = {}): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (opts.ari) {
      const wait = lastAriCall + ARI_SPACING_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastAriCall = Date.now();
    }
    const res = await fetch(`${BASE()}${path}`, {
      method,
      headers: { "user-api-key": apiKey(), "content-type": "application/json", accept: "application/json" },
      body: body === undefined ? null : JSON.stringify(body),
    });
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    const text = await res.text();
    const json = text ? (JSON.parse(text) as T & { errors?: unknown }) : ({} as T);
    if (!res.ok) {
      const detail = JSON.stringify((json as { errors?: unknown }).errors ?? json).slice(0, 400);
      throw new ChannexError(`Channex ${res.status}: ${detail}`, res.status);
    }
    return json;
  }
  throw new ChannexError("Channex indisponível depois de várias tentativas (limite de chamadas ou erro do servidor).");
}

export type AriField = "rate" | "min_stay" | "stop_sell" | "availability";
export const ALL_FIELDS: AriField[] = ["rate", "min_stay", "stop_sell", "availability"];
const RESTRICTION_FIELDS: AriField[] = ["rate", "min_stay", "stop_sell"];

/** Campos de filas antigas (sem a coluna fields). */
function legacyFields(reason: string): AriField[] {
  if (reason === "reserva") return ["availability"];
  if (reason === "conexao") return ALL_FIELDS;
  return ["rate", "min_stay", "stop_sell"];
}

type ListingRow = {
  id: string;
  name: string;
  base_price: number;
  min_stay: number;
  max_guests: number | null;
  unidades: number | null;
  pai_id: string | null;
  channex_property_id: string | null;
  channex_room_type_id: string | null;
  channex_rate_plan_id: string | null;
  cliente_id: string | null;
  hospedes_incluidos: number | null;
  valor_hospede_extra: number;
  max_noites: number | null;
  sem_checkin: number[];
  sem_checkout: number[];
};

const LISTING_COLS =
  "id,name,base_price,min_stay,max_guests,unidades,pai_id,channex_property_id,channex_room_type_id,channex_rate_plan_id,cliente_id,hospedes_incluidos,valor_hospede_extra,max_noites,sem_checkin,sem_checkout";

/** Regras de estadia minima do cliente do imovel. */
async function regrasDoCliente(clienteId: string | null): Promise<RegraEstadia[]> {
  if (!clienteId) return [];
  const { data } = await db().from("ch_regras_estadia").select("id,nome,imoveis,de,ate,dias_semana,min_noites,ativo").eq("cliente_id", clienteId).eq("ativo", true);
  return (data ?? []) as RegraEstadia[];
}

/** Cria imovel, tipo de quarto e tarifa na Channex (um imovel Channex por apartamento; hotel/hostel: um imovel para todos os quartos). */
export async function connectListing(listingId: string, appUrl: string) {
  const { data: l, error } = await db().from("ch_listings").select(LISTING_COLS).eq("id", listingId).single<ListingRow>();
  if (error || !l) throw new ChannexError("Imóvel não encontrado.");
  if (l.channex_rate_plan_id) return l;
  const guests = Math.max(1, l.max_guests ?? 2);

  let propertyId = l.channex_property_id;
  let novoImovelChannex = false;
  // Hotel / hostel / pousada: todos os quartos ficam num unico imovel da Channex.
  // Reaproveita o imovel de outro quarto do mesmo cliente, ou um imovel ja criado na Channex com o nome do cliente.
  if (!propertyId && l.cliente_id) {
    const { data: cli } = await db().from("ah_clientes").select("nome,tipo").eq("id", l.cliente_id).maybeSingle<{ nome: string; tipo: string | null }>();
    if (cli?.tipo === "hotel") {
      const { data: irmao } = await db()
        .from("ch_listings")
        .select("channex_property_id")
        .eq("cliente_id", l.cliente_id)
        .not("channex_property_id", "is", null)
        .limit(1)
        .maybeSingle<{ channex_property_id: string }>();
      propertyId = irmao?.channex_property_id ?? null;
      if (!propertyId) {
        const lista = await channex<{ data: { id: string; attributes: { title: string } }[] }>("GET", "/properties?pagination[limit]=100");
        const alvo = cli.nome.trim().toLowerCase();
        propertyId = lista.data.find((x) => x.attributes.title.trim().toLowerCase() === alvo)?.id ?? null;
        novoImovelChannex = !!propertyId;
      }
      if (propertyId) await db().from("ch_listings").update({ channex_property_id: propertyId }).eq("id", l.id);
    }
  }
  if (!propertyId) {
    novoImovelChannex = true;
    const p = await channex<{ data: { id: string } }>("POST", "/properties", {
      property: {
        title: l.name,
        currency: "BRL",
        timezone: "America/Sao_Paulo",
        property_type: "apartment",
        country: "BR",
      },
    });
    propertyId = p.data.id;
    await db().from("ch_listings").update({ channex_property_id: propertyId }).eq("id", l.id);
  }
  let roomTypeId = l.channex_room_type_id;
  if (!roomTypeId) {
    const rt = await channex<{ data: { id: string } }>("POST", "/room_types", {
      room_type: {
        property_id: propertyId,
        title: l.name,
        count_of_rooms: Math.max(1, l.unidades ?? 1),
        occ_adults: guests,
        occ_children: 0,
        occ_infants: 0,
        default_occupancy: guests,
      },
    });
    roomTypeId = rt.data.id;
    await db().from("ch_listings").update({ channex_room_type_id: roomTypeId }).eq("id", l.id);
  }
  const rp = await channex<{ data: { id: string } }>("POST", "/rate_plans", {
    rate_plan: {
      property_id: propertyId,
      room_type_id: roomTypeId,
      title: "Tarifa padrão",
      currency: "BRL",
      sell_mode: "per_room",
      rate_mode: "manual",
      options: [{ occupancy: guests, is_primary: true, rate: 0 }],
    },
  });
  await db().from("ch_listings").update({ channex_rate_plan_id: rp.data.id }).eq("id", l.id);

  // aviso de reserva por webhook (se falhar, o botao "Buscar reservas" continua funcionando); um por imovel da Channex
  try {
    const existentes = await channex<{ data: { attributes: { callback_url: string } }[] }>(
      "GET",
      `/webhooks?filter[property_id]=${propertyId}`,
    ).catch(() => ({ data: [] as { attributes: { callback_url: string } }[] }));
    const url = `${appUrl}/api/reservas/channex/webhook`;
    if (!existentes.data.some((w) => w.attributes?.callback_url === url))
    await channex("POST", "/webhooks", {
      webhook: {
        property_id: propertyId,
        callback_url: url,
        event_mask: "booking",
        is_active: true,
        send_data: false,
        headers: {},
        request_params: {},
      },
    });
  } catch (e) {
    console.warn("[channex] webhook nao criado:", e);
  }

  // primeira carga dos proximos 500 dias para este imovel
  await enqueue([l.id], todayKey(), addDays(todayKey(), 499), "conexao", ALL_FIELDS);
  return { ...l, channex_property_id: propertyId, channex_room_type_id: roomTypeId, channex_rate_plan_id: rp.data.id };
}

/** Anuncios ligados (pai e filhos) que dividem o mesmo espaco fisico. */
async function relacionados(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const [{ data: proprios }, { data: filhos }] = await Promise.all([
    db().from("ch_listings").select("id,pai_id").in("id", ids),
    db().from("ch_listings").select("id").in("pai_id", ids),
  ]);
  const pais = ((proprios ?? []) as { pai_id: string | null }[]).map((x) => x.pai_id).filter((x): x is string => !!x);
  const irmaos = pais.length ? ((await db().from("ch_listings").select("id").in("pai_id", pais)).data ?? []) : [];
  const out = new Set<string>([...pais, ...((filhos ?? []) as { id: string }[]).map((x) => x.id), ...(irmaos as { id: string }[]).map((x) => x.id)]);
  for (const id of ids) out.delete(id);
  return [...out];
}

export async function enqueue(listingIds: string[], from: string, to: string, reason: string, fields?: AriField[]) {
  if (!listingIds.length) return;
  const f = (fields?.length ? fields : legacyFields(reason)).filter((x) => ALL_FIELDS.includes(x));
  const rows = listingIds.map((listing_id) => ({ listing_id, date_from: from, date_to: to, reason, fields: f }));
  if (f.includes("availability"))
    for (const listing_id of await relacionados(listingIds))
      rows.push({ listing_id, date_from: from, date_to: to, reason: "vinculado", fields: ["availability"] });
  const { error } = await db().from("ch_sync_queue").insert(rows);
  if (error) throw new ChannexError(error.message);
}

type Range = { from: string; to: string };

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a.from.localeCompare(b.from));
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.from <= addDays(last.to, 1)) {
      if (r.to > last.to) last.to = r.to;
    } else out.push({ ...r });
  }
  return out;
}

/** Monta os valores de ARI de um imovel num intervalo, so com os campos que mudaram, juntando dias iguais em faixas. */
async function buildAri(l: ListingRow, from: string, to: string, fields: AriField[] = ALL_FIELDS) {
  const want = new Set(fields);
  const [{ data: rates }, { data: bookings }, regras] = await Promise.all([
    db().from("ch_rates").select("date,price,min_stay,closed").eq("listing_id", l.id).gte("date", from).lte("date", to),
    db()
      .from("ch_bookings")
      .select("check_in,check_out")
      .eq("listing_id", l.id)
      .neq("status", "cancelada")
      .lte("check_in", to)
      .gt("check_out", from),
    regrasDoCliente(l.cliente_id),
  ]);
  const rateByDay = new Map((rates ?? []).map((r: { date: string; price: number | null; min_stay: number | null; closed: boolean }) => [r.date, r]));
  const unidades = Math.max(1, l.unidades ?? 1);
  const booked = new Map<string, number>();
  for (const b of (bookings ?? []) as { check_in: string; check_out: string }[])
    for (let d = b.check_in; d < b.check_out; d = addDays(d, 1)) booked.set(d, (booked.get(d) ?? 0) + 1);
  // espaco compartilhado: reserva no pai fecha os filhos; reserva em qualquer filho fecha o pai
  const fechado = new Set<string>();
  const vinc = [
    ...(l.pai_id ? [l.pai_id] : []),
    ...(((await db().from("ch_listings").select("id").eq("pai_id", l.id)).data ?? []) as { id: string }[]).map((x) => x.id),
  ];
  if (vinc.length) {
    const { data: outras } = await db()
      .from("ch_bookings")
      .select("check_in,check_out")
      .in("listing_id", vinc)
      .neq("status", "cancelada")
      .lte("check_in", to)
      .gt("check_out", from);
    for (const b of (outras ?? []) as { check_in: string; check_out: string }[])
      for (let d = b.check_in; d < b.check_out; d = addDays(d, 1)) fechado.add(d);
  }

  type Day = { date: string; rate: string; minStay: number; stopSell: boolean; avail: number; cta: boolean; ctd: boolean };
  const days: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = rateByDay.get(d);
    days.push({
      date: d,
      rate: Number(r?.price ?? l.base_price).toFixed(2),
      minStay: estadiaMinima(l, d, regras, r?.min_stay == null ? null : Number(r.min_stay)),
      cta: semEntrada(l, d),
      ctd: semSaida(l, d),
      stopSell: Boolean(r?.closed),
      avail: fechado.has(d) ? 0 : Math.max(0, unidades - (booked.get(d) ?? 0)),
    });
  }
  const restrictions: Json[] = [];
  const availability: Json[] = [];
  let i = 0;
  while (i < days.length) {
    const a = days[i]!;
    let j = i;
    const same = (b: Day) =>
      (!want.has("rate") || b.rate === a.rate) &&
      (!want.has("min_stay") || (b.minStay === a.minStay && b.cta === a.cta && b.ctd === a.ctd)) &&
      (!want.has("stop_sell") || b.stopSell === a.stopSell);
    while (j + 1 < days.length && same(days[j + 1]!)) j++;
    const v: Json = {
      property_id: l.channex_property_id,
      rate_plan_id: l.channex_rate_plan_id,
      date_from: a.date,
      date_to: days[j]!.date,
    };
    if (want.has("rate")) v["rate"] = a.rate;
    if (want.has("min_stay")) {
      v["min_stay_arrival"] = a.minStay;
      v["closed_to_arrival"] = a.cta;
      v["closed_to_departure"] = a.ctd;
      v["max_stay"] = l.max_noites && l.max_noites > 0 ? l.max_noites : 0;
    }
    if (want.has("stop_sell")) v["stop_sell"] = a.stopSell;
    if (RESTRICTION_FIELDS.some((f) => want.has(f))) restrictions.push(v);
    i = j + 1;
  }
  i = 0;
  while (want.has("availability") && i < days.length) {
    const a = days[i]!;
    let j = i;
    while (j + 1 < days.length && days[j + 1]!.avail === a.avail) j++;
    availability.push({
      property_id: l.channex_property_id,
      room_type_id: l.channex_room_type_id,
      date_from: a.date,
      date_to: days[j]!.date,
      availability: a.avail,
    });
    i = j + 1;
  }
  return { restrictions, availability };
}

async function log(kind: string, res: { data?: { id: string }[]; meta?: { warnings?: unknown[] } } | null, count: number, clienteId: string | null) {
  const warnings = res?.meta?.warnings?.length ? JSON.stringify(res.meta.warnings).slice(0, 2000) : null;
  await db().from("ch_sync_log").insert({ kind, task_id: res?.data?.[0]?.id ?? null, values_count: count, warnings, error: null, ...(clienteId ? { cliente_id: clienteId } : {}) });
  return { taskId: res?.data?.[0]?.id ?? null, warnings };
}

type AriResult = { restrictionsTask: string | null; availabilityTask: string | null; values: number; warnings: string | null };

/** Envia restricoes (1 chamada) e disponibilidade (1 chamada) para varios imoveis/faixas. */
type AriItem = { listing: ListingRow; ranges: Range[]; fields: AriField[] };

async function pushAri(items: AriItem[], kind: string): Promise<AriResult> {
  const restrictions: Json[] = [];
  const availability: Json[] = [];
  const today = todayKey();
  const horizon = addDays(today, 499);
  for (const { listing, ranges, fields } of items) {
    for (const r of ranges) {
      const from = r.from < today ? today : r.from;
      const to = r.to > horizon ? horizon : r.to;
      if (from > to) continue;
      const v = await buildAri(listing, from, to, fields);
      restrictions.push(...v.restrictions);
      availability.push(...v.availability);
    }
  }
  // a Channex aceita uma propriedade por chamada: agrupa por imovel (1 chamada de cada tipo por imovel)
  const out: AriResult = { restrictionsTask: null, availabilityTask: null, values: restrictions.length + availability.length, warnings: null };
  const byProp = <T extends Json>(vals: T[]) => {
    const m = new Map<string, T[]>();
    for (const v of vals) {
      const k = String(v["property_id"]);
      m.set(k, [...(m.get(k) ?? []), v]);
    }
    return m;
  };
  const clienteDe = (prop: string) => items.find((i) => i.listing.channex_property_id === prop)?.listing.cliente_id ?? null;
  const tasksA: string[] = [];
  const tasksR: string[] = [];
  const warns: string[] = [];
  for (const [prop, vals] of byProp(availability)) {
    const res = await channex<{ data: { id: string }[]; meta: { warnings?: unknown[] } }>("POST", "/availability", { values: vals }, { ari: true });
    const l = await log(`${kind}:availability`, res, vals.length, clienteDe(prop));
    if (l.taskId) tasksA.push(l.taskId);
    if (l.warnings) warns.push(l.warnings);
  }
  for (const [prop, vals] of byProp(restrictions)) {
    const res = await channex<{ data: { id: string }[]; meta: { warnings?: unknown[] } }>("POST", "/restrictions", { values: vals }, { ari: true });
    const l = await log(`${kind}:restrictions`, res, vals.length, clienteDe(prop));
    if (l.taskId) tasksR.push(l.taskId);
    if (l.warnings) warns.push(l.warnings);
  }
  out.availabilityTask = tasksA.join(",") || null;
  out.restrictionsTask = tasksR.join(",") || null;
  out.warnings = warns.join(" | ") || null;
  return out;
}

async function connectedListings(ids?: string[]) {
  let q = db().from("ch_listings").select(LISTING_COLS).eq("active", true).not("channex_rate_plan_id", "is", null);
  if (ids) q = q.in("id", ids);
  const { data, error } = await q;
  if (error) throw new ChannexError(error.message);
  return (data ?? []) as ListingRow[];
}

/** Processa a fila: junta as alteracoes pendentes de cada imovel e manda 1 chamada por tipo por imovel. */
export async function processQueue() {
  const { data: pending, error } = await db()
    .from("ch_sync_queue")
    .select("id,listing_id,date_from,date_to,attempts,reason,fields")
    .eq("status", "pendente")
    .order("created_at")
    .limit(500);
  if (error) throw new ChannexError(error.message);
  if (!pending?.length) return { sent: 0 };
  const listings = await connectedListings([...new Set(pending.map((p) => p.listing_id as string))]);
  const byId = new Map(listings.map((l) => [l.id, l]));
  const usable = pending.filter((p) => byId.has(p.listing_id as string));
  const skipped = pending.filter((p) => !byId.has(p.listing_id as string)).map((p) => p.id);
  if (skipped.length) await db().from("ch_sync_queue").update({ status: "enviado", error: "imóvel sem Channex" }).in("id", skipped);
  if (!usable.length) return { sent: 0 };

  // so o que mudou: cada alteracao leva so os campos alterados (preco, estadia minima, fechamento, disponibilidade)
  const groups = new Map<string, Map<string, Range[]>>();
  for (const p of usable) {
    const g = groups.get(p.listing_id as string) ?? new Map<string, Range[]>();
    const f = ((p.fields as AriField[] | null)?.length ? (p.fields as AriField[]) : legacyFields(String(p.reason)))
      .slice()
      .sort();
    const key = f.join(",");
    g.set(key, [...(g.get(key) ?? []), { from: p.date_from as string, to: p.date_to as string }]);
    groups.set(p.listing_id as string, g);
  }
  let sent = 0;
  let failed = 0;
  const tasks: string[] = [];
  const warnings: string[] = [];
  // um envio por imovel da Channex (todos os anuncios dele juntos): 1 chamada de disponibilidade + 1 de restricoes
  const porProp = new Map<string, string[]>();
  for (const id of groups.keys()) {
    const prop = String(byId.get(id)!.channex_property_id);
    porProp.set(prop, [...(porProp.get(prop) ?? []), id]);
  }
  for (const ids of porProp.values()) {
    // cada anuncio vira uma faixa so (do primeiro ao ultimo dia alterado) com todos os campos: menos leituras no banco
    // e menos chamadas; reenviar dias sem mudanca nao altera nada no canal
    const items: AriItem[] = ids.map((id) => {
      const listing = byId.get(id)!;
      const g = [...groups.get(id)!];
      const todas = g.flatMap(([, ranges]) => ranges);
      const from = todas.reduce((m, r) => (r.from < m ? r.from : m), todas[0]!.from);
      const to = todas.reduce((m, r) => (r.to > m ? r.to : m), todas[0]!.to);
      const fields = [...new Set(g.flatMap(([key]) => key.split(",") as AriField[]))];
      return { listing, ranges: [{ from, to }], fields };
    });
    const rows = usable.filter((p) => ids.includes(p.listing_id as string));
    try {
      const r = await pushAri(items, "delta");
      const t = [r.availabilityTask, r.restrictionsTask].filter(Boolean).join(",");
      if (t) tasks.push(t);
      if (r.warnings) warnings.push(r.warnings);
      await db()
        .from("ch_sync_queue")
        .update({ status: "enviado", sent_at: new Date().toISOString(), task_ids: t || null, warnings: r.warnings, error: null })
        .in("id", rows.map((p) => p.id));
      sent += rows.length;
    } catch (e) {
      failed += rows.length;
      const msg = e instanceof Error ? e.message : String(e);
      for (const p of rows)
        await db()
          .from("ch_sync_queue")
          .update({ attempts: (p.attempts as number) + 1, error: msg, status: (p.attempts as number) + 1 >= 5 ? "erro" : "pendente" })
          .eq("id", p.id);
    }
  }
  if (failed && !sent) throw new ChannexError("Nenhuma alteração foi aceita pela Channex. Veja os erros na fila.");
  return { sent, failed, tasks: tasks.join(",") || null, warnings: warnings.join(" | ") || null };
}

/** Sincronizacao completa (500 dias, todos os imoveis): 1 chamada de disponibilidade + 1 de tarifas. */
export async function fullSync() {
  const listings = await connectedListings();
  if (!listings.length) throw new ChannexError("Nenhum imóvel conectado à Channex.");
  const from = todayKey();
  const to = addDays(from, 499);
  const r = await pushAri(listings.map((l) => ({ listing: l, ranges: [{ from, to }], fields: ALL_FIELDS })), "full");
  await db().from("ch_sync_queue").update({ status: "enviado", sent_at: new Date().toISOString(), error: "coberto pela sincronização completa" }).eq("status", "pendente");
  return { listings: listings.length, ...r };
}

type ChRoom = {
  room_type_id?: string | null;
  checkin_date?: string | null;
  checkout_date?: string | null;
  amount?: string | number | null;
  occupancy?: { adults?: number; children?: number } | null;
};
type BookingAttrs = {
  booking_id?: string;
  id?: string;
  property_id: string;
  status: "new" | "modified" | "cancelled";
  ota_name?: string | null;
  ota_reservation_code?: string | null;
  arrival_date: string;
  departure_date: string;
  amount?: string | number | null;
  customer?: { name?: string | null; surname?: string | null; phone?: string | null; mail?: string | null } | null;
  occupancy?: { adults?: number; children?: number } | null;
  rooms?: ChRoom[];
  notes?: string | null;
};
type Revision = { id: string; attributes: BookingAttrs };

function channelFromOta(ota?: string | null): string {
  const o = (ota ?? "").toLowerCase();
  if (o.includes("airbnb")) return "airbnb";
  if (o.includes("booking")) return "booking";
  if (o.includes("expedia")) return "expedia";
  if (o.includes("despegar") || o.includes("decolar")) return "decolar";
  return o ? "outro" : "direto";
}

type Mapa = { byRoom: Map<string, string>; byProperty: Map<string, string[]> };

async function mapaAnuncios(): Promise<Mapa> {
  const { data } = await db().from("ch_listings").select("id,channex_property_id,channex_room_type_id").not("channex_property_id", "is", null);
  const byRoom = new Map<string, string>();
  const byProperty = new Map<string, string[]>();
  for (const l of (data ?? []) as { id: string; channex_property_id: string; channex_room_type_id: string | null }[]) {
    if (l.channex_room_type_id) byRoom.set(l.channex_room_type_id, l.id);
    byProperty.set(l.channex_property_id, [...(byProperty.get(l.channex_property_id) ?? []), l.id]);
  }
  return { byRoom, byProperty };
}

/**
 * Grava uma reserva da Channex no calendario: uma linha por quarto/cama da reserva, no anuncio do tipo de quarto.
 * Imovel com um anuncio so (apartamento) continua caindo nele mesmo sem tipo de quarto.
 */
async function gravarReserva(
  bookingId: string,
  revisionId: string | null,
  a: BookingAttrs,
  mapa: Mapa,
  touched: { listingId: string; from: string; to: string }[],
): Promise<{ saved: number; conflicts: number }> {
  const doImovel = mapa.byProperty.get(a.property_id) ?? [];
  if (!doImovel.length) return { saved: 0, conflicts: 0 };
  const { data: antigas } = await db().from("ch_bookings").select("id,listing_id,check_in,check_out,channex_room_idx").eq("channex_booking_id", bookingId);
  const existentes = (antigas ?? []) as { id: string; listing_id: string; check_in: string; check_out: string; channex_room_idx: number }[];
  for (const e of existentes) touched.push({ listingId: e.listing_id, from: e.check_in, to: addDays(e.check_out, -1) });
  if (a.status === "cancelled") {
    if (existentes.length) await db().from("ch_bookings").update({ status: "cancelada", channex_revision_id: revisionId }).eq("channex_booking_id", bookingId);
    return { saved: existentes.length ? 1 : 0, conflicts: 0 };
  }
  const rooms: ChRoom[] = a.rooms?.length ? a.rooms : [{ room_type_id: null }];
  let conflicts = 0;
  const usados = new Set<number>();
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i]!;
    const listingId = (r.room_type_id && mapa.byRoom.get(r.room_type_id)) || (doImovel.length === 1 ? doImovel[0]! : null);
    if (!listingId) continue;
    const checkIn = r.checkin_date || a.arrival_date;
    const checkOut = r.checkout_date || a.departure_date;
    const guests = (r.occupancy?.adults ?? (rooms.length === 1 ? a.occupancy?.adults : 0) ?? 0) + (r.occupancy?.children ?? 0);
    const total = r.amount != null ? Number(r.amount) : rooms.length === 1 && a.amount != null ? Number(a.amount) : null;
    const row = {
      listing_id: listingId,
      guest_name: [a.customer?.name, a.customer?.surname].filter(Boolean).join(" ") || "Hóspede",
      phone: a.customer?.phone ?? null,
      guests: guests || null,
      channel: channelFromOta(a.ota_name),
      check_in: checkIn,
      check_out: checkOut,
      total,
      status: "confirmada",
      ota_code: a.ota_reservation_code ?? null,
      channex_booking_id: bookingId,
      channex_room_idx: i,
      channex_revision_id: revisionId,
      notes: (rooms.length > 1 ? `Reserva com ${rooms.length} quartos/camas (${i + 1}/${rooms.length}). ` : "") + (a.notes ?? ""),
    };
    const ex = existentes.find((e) => e.channex_room_idx === i);
    usados.add(i);
    const q = ex ? db().from("ch_bookings").update(row).eq("id", ex.id) : db().from("ch_bookings").insert(row);
    const { error } = await q;
    if (error?.message.includes("ch_bookings_sem_sobreposicao")) {
      // conflito com outra reserva confirmada: entra como pendente para a equipe decidir
      const pend = { ...row, status: "pendente", notes: `CONFLITO de datas com outra reserva. ${row.notes}`.trim() };
      const q2 = ex ? db().from("ch_bookings").update(pend).eq("id", ex.id) : db().from("ch_bookings").insert(pend);
      const { error: e2 } = await q2;
      if (e2) throw new ChannexError(e2.message);
      conflicts++;
    } else if (error) throw new ChannexError(error.message);
    touched.push({ listingId, from: checkIn, to: addDays(checkOut, -1) });
  }
  // quartos que sairam da reserva (modificacao)
  for (const e of existentes) if (!usados.has(e.channex_room_idx)) await db().from("ch_bookings").update({ status: "cancelada" }).eq("id", e.id);
  return { saved: 1, conflicts };
}

/** Le o feed de revisoes nao confirmadas, grava no calendario e confirma (ack) cada uma. */
export async function pullBookings(opts: { reimportar?: boolean } = {}) {
  const mapa = await mapaAnuncios();
  const feed = await channex<{ data: Revision[] }>("GET", "/booking_revisions/feed");
  let saved = 0;
  let conflicts = 0;
  const touched: { listingId: string; from: string; to: string }[] = [];
  for (const rev of feed.data ?? []) {
    const a = rev.attributes;
    const r = await gravarReserva(a.booking_id ?? "", rev.id, a, mapa, touched);
    saved += r.saved;
    conflicts += r.conflicts;
    await channex("POST", `/booking_revisions/${rev.id}/ack`);
  }
  // reimporta as reservas futuras dos imoveis com varios quartos (hostel/pousada), para corrigir o quarto de cada uma
  if (opts.reimportar) {
    const hoje = todayKey();
    for (const [prop, ids] of mapa.byProperty) {
      if (ids.length < 2) continue;
      for (let page = 1; page <= 10; page++) {
        const res = await channex<{ data: { id: string; attributes: BookingAttrs }[] }>(
          "GET",
          `/bookings?filter[property_id]=${prop}&filter[departure_date][gte]=${hoje}&pagination[page]=${page}&pagination[limit]=100`,
        );
        for (const b of res.data ?? []) {
          const r = await gravarReserva(b.id, null, b.attributes, mapa, touched);
          saved += r.saved;
          conflicts += r.conflicts;
        }
        if ((res.data ?? []).length < 100) break;
      }
    }
  }
  // uma entrada na fila por anuncio (o Worker tem limite de chamadas por execucao)
  if (touched.length) {
    const ids = [...new Set(touched.map((t) => t.listingId))];
    const from = touched.reduce((m, t) => (t.from < m ? t.from : m), touched[0]!.from);
    const to = touched.reduce((m, t) => (t.to > m ? t.to : m), touched[0]!.to);
    await enqueue(ids, from, to, "reserva", ["availability"]);
    if (!opts.reimportar) await processQueue().catch((e) => console.warn("[channex] envio apos reserva falhou:", e));
  }
  return { revisions: feed.data?.length ?? 0, saved, conflicts, pendentes: opts.reimportar && touched.length ? "fila" : null };
}

// ---------- tarifas: hospede extra e margem por canal ----------

type CanalMargem = { canal: string; markup_pct: number };

/**
 * Atualiza a tarifa padrao do imovel com o valor por hospede extra e cria/atualiza uma tarifa derivada
 * por canal com a margem dele (herda estadia minima, fechamentos e disponibilidade da tarifa padrao).
 * Cada canal precisa estar mapeado para a sua tarifa no painel da Channex.
 */
export async function syncTarifas(listingId: string) {
  const { data: l, error } = await db().from("ch_listings").select(LISTING_COLS).eq("id", listingId).single<ListingRow>();
  if (error || !l) throw new ChannexError("Imóvel não encontrado.");
  if (!l.channex_rate_plan_id || !l.channex_property_id || !l.channex_room_type_id) throw new ChannexError("Imóvel ainda não conectado à Channex.");
  const options = opcoesOcupacao(l);
  await channex("PUT", `/rate_plans/${l.channex_rate_plan_id}`, {
    rate_plan: { title: "Tarifa padrão", rate_mode: options.length > 1 ? "derived" : "manual", options },
  });

  const { data: canais } = await db().from("fin_canais").select("canal,markup_pct").eq("cliente_id", l.cliente_id ?? "");
  const { data: existentes } = await db().from("ch_tarifas_canal").select("id,canal,channex_rate_plan_id").eq("listing_id", l.id);
  const porCanal = new Map(((existentes ?? []) as { id: string; canal: string; channex_rate_plan_id: string | null }[]).map((t) => [t.canal, t]));
  const feitos: { canal: string; markup: number; rate_plan_id: string }[] = [];
  for (const c of ((canais ?? []) as CanalMargem[]).filter((x) => x.canal !== "direto" && Number(x.markup_pct) > 0)) {
    const markup = Number(c.markup_pct);
    const body = {
      rate_plan: {
        property_id: l.channex_property_id,
        room_type_id: l.channex_room_type_id,
        parent_rate_plan_id: l.channex_rate_plan_id,
        title: `Tarifa ${c.canal} (+${markup}%)`,
        currency: "BRL",
        sell_mode: "per_room",
        rate_mode: "cascade",
        inherit_rate: true,
        inherit_closed_to_arrival: true,
        inherit_closed_to_departure: true,
        inherit_stop_sell: true,
        inherit_min_stay_arrival: true,
        inherit_min_stay_through: true,
        inherit_max_stay: true,
        inherit_availability_offset: true,
        options: options.map((o) => ({ occupancy: o.occupancy, is_primary: o.is_primary, rate: 0, derived_option: { rate: [["increase_by_percent", markup.toFixed(2)]] } })),
      },
    };
    const atual = porCanal.get(c.canal);
    let id = atual?.channex_rate_plan_id ?? null;
    if (id) await channex("PUT", `/rate_plans/${id}`, body);
    else id = (await channex<{ data: { id: string } }>("POST", "/rate_plans", body)).data.id;
    await db()
      .from("ch_tarifas_canal")
      .upsert(
        { listing_id: l.id, canal: c.canal, markup_pct: markup, channex_rate_plan_id: id, cliente_id: l.cliente_id, atualizado_em: new Date().toISOString() },
        { onConflict: "listing_id,canal" },
      );
    feitos.push({ canal: c.canal, markup, rate_plan_id: id });
  }
  // reenvia estadia minima, dias sem entrada/saida e maximo de noites para os proximos 500 dias
  await enqueue([l.id], todayKey(), addDays(todayKey(), 499), "regras", ["min_stay"]);
  return { imovel: l.name, ocupacoes: options.length, canais: feitos };
}
