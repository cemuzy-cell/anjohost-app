import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase as typedClient } from "@/integrations/supabase/client";
import { addDays, range, weekday } from "./dates";
import { channexEnqueue } from "./channex.functions";
import { diariaPorHospedes } from "./regras-reserva";

export type AriChange = { listingId: string; from: string; to: string; fields: ("rate" | "min_stay" | "stop_sell" | "availability")[] };

/** Avisa a Channex do que mudou, so com os campos alterados (so imoveis conectados). */
export function notifyChannex(listings: Listing[], changes: AriChange[], reason: string) {
  const items = changes.filter((c) => c.fields.length && c.to >= c.from && listings.find((l) => l.id === c.listingId)?.channex_rate_plan_id);
  if (!items.length) return Promise.resolve(null);
  return channexEnqueue({ data: { reason, items } }).catch((e: unknown) => ({
    ok: false as const,
    error: e instanceof Error ? e.message : String(e),
  }));
}

/** Agrupa dias seguidos com os mesmos campos alterados em faixas. */
function toChanges(listingId: string, perDay: { date: string; fields: AriChange["fields"] }[]): AriChange[] {
  const out: AriChange[] = [];
  for (const d of perDay) {
    if (!d.fields.length) continue;
    const last = out[out.length - 1];
    if (last && last.fields.join() === d.fields.join() && addDays(last.to, 1) === d.date) last.to = d.date;
    else out.push({ listingId, from: d.date, to: d.date, fields: d.fields });
  }
  return out;
}

// As tabelas do modulo Reservas ainda nao estao nos tipos gerados; usamos o cliente sem tipos.
export const db = typedClient as unknown as SupabaseClient;

export type Listing = {
  id: string;
  name: string;
  short_name: string | null;
  base_price: number;
  min_stay: number;
  max_guests: number | null;
  unidades?: number | null;
  regiao?: string | null;
  comodidades?: string | null;
  preco_auto_min?: number | null;
  preco_auto_max?: number | null;
  active: boolean;
  sort_order: number;
  channex_room_type_id: string | null;
  channex_rate_plan_id: string | null;
  hospedes_incluidos?: number | null;
  valor_hospede_extra?: number;
  max_noites?: number | null;
  sem_checkin?: number[];
  sem_checkout?: number[];
};

export type Rate = {
  listing_id: string;
  date: string;
  price: number | null;
  min_stay: number | null;
  closed: boolean;
};

export type Booking = {
  id: string;
  listing_id: string;
  guest_name: string;
  guests: number | null;
  phone: string | null;
  channel: string;
  check_in: string;
  check_out: string;
  total: number | null;
  status: "confirmada" | "pendente" | "cancelada";
  notes: string | null;
  email?: string | null;
  hora_entrada?: string | null;
  hora_saida?: string | null;
  valor_pago?: number;
  documento?: string | null;
  contato_emergencia?: string | null;
  guia_token?: string;
  ficha_enviada_em?: string | null;
};

export const CHANNELS: Record<string, { label: string; className: string }> = {
  direto: { label: "Direto", className: "bg-[#1E3D3A] text-[#F4EFE7]" },
  airbnb: { label: "Airbnb", className: "bg-[#E0565B] text-white" },
  booking: { label: "Booking", className: "bg-[#1F4F9E] text-white" },
  expedia: { label: "Expedia", className: "bg-[#F2C14E] text-[#1A201E]" },
  decolar: { label: "Decolar", className: "bg-[#7A3E9D] text-white" },
  hostelworld: { label: "Hostelworld", className: "bg-[#F15A22] text-white" },
  outro: { label: "Outro", className: "bg-[#6A6259] text-white" },
};

const OTHER = { label: "Outro", className: "bg-[#6A6259] text-white" };
export function channelInfo(c: string): { label: string; className: string } {
  return CHANNELS[c] ?? OTHER;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(translate(error.message));
}

export function translate(msg: string): string {
  if (msg.includes("ch_bookings_sem_sobreposicao")) return "Já existe uma reserva nessas datas para este imóvel.";
  if (msg.includes("ch_bookings_datas")) return "O check-out precisa ser depois do check-in.";
  if (msg.includes("does not exist")) return "As tabelas do módulo Reservas ainda não foram criadas no banco.";
  return msg;
}

export async function loadListings(): Promise<Listing[]> {
  const { data, error } = await db
    .from("ch_listings")
    .select("id,name,short_name,base_price,min_stay,max_guests,unidades,regiao,comodidades,preco_auto_min,preco_auto_max,active,sort_order,channex_room_type_id,channex_rate_plan_id,hospedes_incluidos,valor_hospede_extra,max_noites,sem_checkin,sem_checkout")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  fail(error);
  return (data ?? []) as Listing[];
}

export async function loadWindow(start: string, days: number) {
  const end = addDays(start, days);
  const [rates, bookings] = await Promise.all([
    db.from("ch_rates").select("listing_id,date,price,min_stay,closed").gte("date", start).lt("date", end),
    db
      .from("ch_bookings")
      .select("id,listing_id,guest_name,guests,phone,channel,check_in,check_out,total,status,notes,email,hora_entrada,hora_saida,valor_pago,documento,contato_emergencia,guia_token,ficha_enviada_em")
      .neq("status", "cancelada")
      .lt("check_in", end)
      .gt("check_out", start)
      .order("check_in"),
  ]);
  fail(rates.error);
  fail(bookings.error);
  return { rates: (rates.data ?? []) as Rate[], bookings: (bookings.data ?? []) as Booking[] };
}

export async function saveListing(l: Partial<Listing> & { name: string }) {
  const payload = {
    name: l.name,
    short_name: l.short_name || null,
    base_price: l.base_price ?? 0,
    min_stay: l.min_stay ?? 1,
    max_guests: l.max_guests ?? null,
    unidades: Math.max(1, Number(l.unidades) || 1),
    regiao: l.regiao?.trim() || null,
    comodidades: l.comodidades?.trim() || null,
  };
  const q = l.id ? db.from("ch_listings").update(payload).eq("id", l.id) : db.from("ch_listings").insert(payload);
  const { error } = await q;
  fail(error);
}

export type AcrescimoRow = { id: string; nome: string; de: string; ate: string; pct: number; imoveis: string[] | null; ativo: boolean };

/** Acrescimos por periodo (% em cima do preco sugerido), do cliente atual. */
export async function loadAcrescimos(): Promise<AcrescimoRow[]> {
  const { data, error } = await db.from("ch_acrescimos").select("id,nome,de,ate,pct,imoveis,ativo").order("de");
  fail(error);
  return ((data ?? []) as AcrescimoRow[]).map((a) => ({ ...a, pct: Number(a.pct) }));
}

export async function saveAcrescimo(a: { nome: string; de: string; ate: string; pct: number }) {
  const { error } = await db.from("ch_acrescimos").insert(a);
  fail(error);
}

export async function removeAcrescimo(id: string) {
  const { error } = await db.from("ch_acrescimos").update({ ativo: false }).eq("id", id);
  fail(error);
}

/** Grava o preco base (e minimo/maximo do automatico) sugerido pela IA e manda os proximos 500 dias aos canais. */
export async function aplicarPrecoBase(linhas: { listing_id: string; preco_base: number; minimo: number; maximo: number }[], listings: Listing[]) {
  for (const l of linhas) {
    const { error } = await db.from("ch_listings").update({ base_price: l.preco_base, preco_auto_min: l.minimo, preco_auto_max: l.maximo }).eq("id", l.listing_id);
    fail(error);
  }
  const hoje = new Date().toISOString().slice(0, 10);
  const atualizados = listings.map((l) => {
    const n = linhas.find((x) => x.listing_id === l.id);
    return n ? { ...l, base_price: n.preco_base } : l;
  });
  void notifyChannex(atualizados, linhas.map((l) => ({ listingId: l.listing_id, from: hoje, to: addDays(hoje, 499), fields: ["rate"] as AriChange["fields"] })), "preco-base-ia");
  return linhas.length;
}

export async function archiveListing(id: string) {
  const { error } = await db.from("ch_listings").update({ active: false }).eq("id", id);
  fail(error);
}

export type PricingInput = {
  listingIds: string[];
  from: string;
  to: string; // inclusivo
  weekdays: number[];
  mode: "fixo" | "percentual" | "base" | "manter";
  price?: number | undefined;
  percent?: number | undefined;
  minStay?: number | null | undefined;
  closed?: boolean | null | undefined;
};

/** Grava preco/estadia minima/fechamento dia a dia (uma linha por imovel e data). */
export async function applyPricing(input: PricingInput, current: Map<string, Rate>, listings: Listing[]) {
  const days = range(input.from, Math.max(1, (Date.parse(input.to) - Date.parse(input.from)) / 86_400_000 + 1))
    .filter((d) => input.weekdays.includes(weekday(d)));
  if (!days.length) throw new Error("Nenhum dia da semana selecionado dentro do período.");
  const byId = new Map(listings.map((l) => [l.id, l]));

  if (input.mode === "base" && input.minStay === undefined && input.closed === undefined) {
    // volta tudo ao padrao do imovel
    for (const id of input.listingIds) {
      const { error } = await db.from("ch_rates").delete().eq("listing_id", id).in("date", days);
      fail(error);
    }
    const changes = input.listingIds.flatMap((id) => {
      const l = byId.get(id);
      return toChanges(id, days.map((date) => {
        const cur = current.get(`${id}|${date}`);
        const f: AriChange["fields"] = [];
        if (cur && cur.price != null && cur.price !== l?.base_price) f.push("rate");
        if (cur && cur.min_stay != null && cur.min_stay !== l?.min_stay) f.push("min_stay");
        if (cur?.closed) f.push("stop_sell");
        return { date, fields: f };
      }));
    });
    void notifyChannex(listings, changes, "preco");
    return days.length * input.listingIds.length;
  }

  const rows = input.listingIds.flatMap((id) =>
    days.map((date) => {
      const cur = current.get(`${id}|${date}`);
      const listing = byId.get(id);
      const effective = cur?.price ?? listing?.base_price ?? 0;
      let price: number | null = cur?.price ?? null;
      if (input.mode === "fixo" && input.price != null) price = input.price;
      if (input.mode === "percentual" && input.percent != null)
        price = Math.max(0, Math.round(effective * (1 + input.percent / 100)));
      if (input.mode === "base") price = null;
      return {
        listing_id: id,
        date,
        price,
        min_stay: input.minStay === undefined ? cur?.min_stay ?? null : input.minStay,
        closed: input.closed == null ? cur?.closed ?? false : input.closed,
        updated_at: new Date().toISOString(),
        synced_at: null,
      };
    }),
  );
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("ch_rates").upsert(rows.slice(i, i + 500), { onConflict: "listing_id,date" });
    fail(error);
  }
  // so os campos que de fato mudaram em cada dia
  const changes = input.listingIds.flatMap((id) => {
    const l = byId.get(id);
    return toChanges(id, rows.filter((r) => r.listing_id === id).map((r) => {
      const cur = current.get(`${id}|${r.date}`);
      const f: AriChange["fields"] = [];
      if ((r.price ?? l?.base_price) !== (cur?.price ?? l?.base_price)) f.push("rate");
      if ((r.min_stay ?? l?.min_stay) !== (cur?.min_stay ?? l?.min_stay)) f.push("min_stay");
      if (Boolean(r.closed) !== Boolean(cur?.closed)) f.push("stop_sell");
      return { date: r.date, fields: f };
    }));
  });
  void notifyChannex(listings, changes, "preco");
  return rows.length;
}

export async function saveBooking(b: Partial<Booking> & Pick<Booking, "listing_id" | "guest_name" | "check_in" | "check_out">) {
  const payload = {
    listing_id: b.listing_id,
    guest_name: b.guest_name,
    guests: b.guests ?? null,
    phone: b.phone || null,
    channel: b.channel ?? "direto",
    check_in: b.check_in,
    check_out: b.check_out,
    total: b.total ?? null,
    status: b.status ?? "confirmada",
    notes: b.notes || null,
    email: b.email || null,
    hora_entrada: b.hora_entrada || null,
    hora_saida: b.hora_saida || null,
    documento: b.documento || null,
    contato_emergencia: b.contato_emergencia || null,
  };
  const q = b.id ? db.from("ch_bookings").update(payload).eq("id", b.id).select("id").single() : db.from("ch_bookings").insert(payload).select("id").single();
  const { data, error } = await q;
  fail(error);
  return (data as { id: string } | null)?.id ?? b.id ?? null;
}

export type HospedeReserva = {
  id?: string; nome: string; documento: string | null; nascimento: string | null; telefone: string | null; email: string | null; principal: boolean;
  doc_tipo?: string | null; nacionalidade?: string | null; doc_frente?: string | null; doc_verso?: string | null; selfie?: string | null; enviado_pelo_hospede?: boolean;
};

export async function loadHospedes(bookingId: string): Promise<HospedeReserva[]> {
  const { data, error } = await db.from("ch_reserva_hospedes").select("id,nome,documento,nascimento,telefone,email,principal,doc_tipo,nacionalidade,doc_frente,doc_verso,selfie,enviado_pelo_hospede").eq("booking_id", bookingId).order("created_at");
  fail(error);
  return (data ?? []) as HospedeReserva[];
}

/** Regrava a lista de acompanhantes da reserva. */
export async function saveHospedes(bookingId: string, lista: HospedeReserva[]) {
  const limpos = lista.filter((h) => h.nome.trim()).map((h) => ({
    booking_id: bookingId,
    nome: h.nome.trim(),
    documento: h.documento?.trim() || null,
    nascimento: h.nascimento || null,
    telefone: h.telefone?.trim() || null,
    email: h.email?.trim() || null,
    principal: false,
    // fotos e dados enviados pelo hospede na ficha continuam ligados a pessoa
    doc_tipo: h.doc_tipo ?? null,
    nacionalidade: h.nacionalidade ?? null,
    doc_frente: h.doc_frente ?? null,
    doc_verso: h.doc_verso ?? null,
    selfie: h.selfie ?? null,
    enviado_pelo_hospede: h.enviado_pelo_hospede ?? false,
  }));
  const { error: e1 } = await db.from("ch_reserva_hospedes").delete().eq("booking_id", bookingId).eq("principal", false);
  fail(e1);
  if (limpos.length) {
    const { error: e2 } = await db.from("ch_reserva_hospedes").insert(limpos);
    fail(e2);
  }
}

/** Soma das diarias do periodo (check-out nao conta). */
export function quote(listing: Listing, checkIn: string, checkOut: string, rates: Map<string, Rate>, hospedes?: number | null) {
  let total = 0;
  let nights = 0;
  let extra = 0;
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) {
    const diaria = rates.get(`${listing.id}|${d}`)?.price ?? listing.base_price;
    const comHospedes = hospedes ? diariaPorHospedes({ hospedes_incluidos: listing.hospedes_incluidos ?? null, max_guests: listing.max_guests, valor_hospede_extra: listing.valor_hospede_extra ?? 0 }, diaria, hospedes) : diaria;
    extra += comHospedes - diaria;
    total += comHospedes;
    nights++;
  }
  return { total, nights, extra };
}

/** Grava precos e estadias minimas sugeridos (mantem o fechamento) e avisa a Channex so do que mudou. */
export async function aplicarSugestoes(
  linhas: { listing_id: string; date: string; price: number; min_stay: number }[],
  current: Map<string, Rate>,
  listings: Listing[],
) {
  if (!linhas.length) return 0;
  const byId = new Map(listings.map((l) => [l.id, l]));
  const rows = linhas.map((r) => {
    const cur = current.get(`${r.listing_id}|${r.date}`);
    const l = byId.get(r.listing_id);
    return {
      listing_id: r.listing_id,
      date: r.date,
      price: r.price === l?.base_price ? null : r.price,
      min_stay: r.min_stay === l?.min_stay ? null : r.min_stay,
      closed: cur?.closed ?? false,
      updated_at: new Date().toISOString(),
      synced_at: null,
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("ch_rates").upsert(rows.slice(i, i + 500), { onConflict: "listing_id,date" });
    fail(error);
  }
  const ids = [...new Set(rows.map((r) => r.listing_id))];
  const changes = ids.flatMap((id) => {
    const l = byId.get(id);
    return toChanges(
      id,
      rows
        .filter((r) => r.listing_id === id)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((r) => {
          const cur = current.get(`${id}|${r.date}`);
          const f: AriChange["fields"] = [];
          if ((r.price ?? l?.base_price) !== (cur?.price ?? l?.base_price)) f.push("rate");
          if ((r.min_stay ?? l?.min_stay) !== (cur?.min_stay ?? l?.min_stay)) f.push("min_stay");
          return { date: r.date, fields: f };
        }),
    );
  });
  void notifyChannex(listings, changes, "preco-ia");
  return rows.length;
}

/** Links temporarios (1 h) para ver as fotos da ficha dos hospedes. */
export async function linksFotosFicha(paths: string[]): Promise<Record<string, string>> {
  const validos = paths.filter(Boolean);
  if (!validos.length) return {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (db as any).storage.from("hospedes-docs").createSignedUrls(validos, 3600);
  const out: Record<string, string> = {};
  for (const d of (data ?? []) as { path: string | null; signedUrl: string | null }[]) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
