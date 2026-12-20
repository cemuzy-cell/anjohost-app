import { APP_URL } from "@/lib/app-url";
// Links from a conversation to SuhCasa Work Day & Night (Suhworkdaynight).
// Its "Nova demanda" page reads hospede / imovel / categoria from the address to pre-fill the form.

export const SUHWORK_URL = `${APP_URL}/operacao`;

/** That app reads the address like TanStack Router: a value that looks like a number/true/null
 * ("98") becomes a non-text value and breaks its form, so such values are sent quoted ("\"98\""). */
export function searchValue(v: string): string {
  try {
    JSON.parse(v);
    return JSON.stringify(v);
  } catch {
    return v;
  }
}

type ConvForLink = {
  channel: string;
  contact_name: string | null;
  contact_phone: string | null;
  listing_name: string | null;
};

/** "Gerar demanda": owner chats open as category "proprietario", every other tab as "atendimento". */
export function demandLink(conv: ConvForLink): string {
  const p = new URLSearchParams();
  const owner = conv.channel === "whatsapp_proprietario";
  p.set("categoria", owner ? "proprietario" : "atendimento");
  const name = (conv.contact_name || (conv.contact_phone ? `+${conv.contact_phone}` : "")).trim();
  if (name && !owner) p.set("hospede", searchValue(name.slice(0, 200)));
  if (conv.listing_name?.trim()) p.set("imovel", searchValue(conv.listing_name.trim().slice(0, 200)));
  return `${SUHWORK_URL}/demandas/nova?${p.toString()}`;
}

/** "Registrar check-in" only makes sense in guest conversations. */
export function canRegisterCheckin(channel: string): boolean {
  return channel !== "whatsapp_proprietario";
}

export function checkinLink(): string {
  return `${SUHWORK_URL}/checkins`;
}

/* ---------- Direct registration through the Suh Work Day & Night API ---------- */

/** Guesty reservations (Airbnb, Booking, outros) are already synced into Suh Work by Guesty itself,
 * so those keep the link; only WhatsApp guests are created there through the API. */
export function checkinViaApi(channel: string): boolean {
  return channel === "whatsapp_hospede";
}

export const DEMAND_CATEGORIES = [
  { id: "atendimento", label: "Atendimento" },
  { id: "manutencao", label: "Manutenção" },
  { id: "utilidades", label: "Utilidades" },
  { id: "proprietario", label: "Proprietário" },
  { id: "mao_de_obra", label: "Mão de obra" },
  { id: "diversas", label: "Diversas" },
] as const;
export type DemandCategory = (typeof DEMAND_CATEGORIES)[number]["id"];

export const DEMAND_PRIORITIES = [
  { id: "baixa", label: "Baixa" },
  { id: "media", label: "Média" },
  { id: "alta", label: "Alta" },
  { id: "urgente", label: "Urgente" },
] as const;
export type DemandPriority = (typeof DEMAND_PRIORITIES)[number]["id"];

export type DemandForm = {
  titulo: string;
  categoria: DemandCategory;
  prioridade: DemandPriority;
  descricao: string;
  imovel: string;
  hospede_nome: string;
  hospede_telefone: string;
  codigo_reserva: string;
};

export type CheckinForm = {
  hospede_nome: string;
  imovel: string;
  data: string; // YYYY-MM-DD
  horario: string; // HH:MM, optional
  checkout: string; // YYYY-MM-DD, optional
  hospedes: string;
  hospede_telefone: string;
  observacoes: string;
  status: "previsto" | "realizado";
};

const opt = (v: string, max: number) => (v.trim() ? v.trim().slice(0, max) : undefined);

/** Rio has no daylight saving: local times are always -03:00. Check-in without time = 15:00. */
export function rioIso(date: string, time = ""): string {
  return `${date}T${/^\d{2}:\d{2}$/.test(time) ? time : "15:00"}:00-03:00`;
}

/** Body for POST /api/public/v1/demandas. `externalId` makes a double click create only one demand. */
export function demandPayload(f: DemandForm, email: string | null, externalId: string) {
  const body: Record<string, unknown> = {
    id_externo: `talk:${externalId}`,
    titulo: f.titulo.trim().slice(0, 200),
    categoria: f.categoria,
    prioridade: f.prioridade,
    status: "aberta",
  };
  const extra = {
    descricao: opt(f.descricao, 4000),
    imovel: opt(f.imovel, 200),
    hospede_nome: opt(f.hospede_nome, 200),
    hospede_telefone: opt(f.hospede_telefone, 40),
    codigo_reserva: opt(f.codigo_reserva, 120),
    registrado_por_email: email?.trim().toLowerCase() || undefined,
  };
  for (const [k, v] of Object.entries(extra)) if (v) body[k] = v;
  return body;
}

/** Body for POST /api/public/v1/checkins. One check-in per conversation: re-sending updates it. */
export function checkinPayload(f: CheckinForm, conversationId: string) {
  const body: Record<string, unknown> = {
    id_externo: `talk:${conversationId}`,
    hospede_nome: f.hospede_nome.trim().slice(0, 200),
    checkin_em: rioIso(f.data, f.horario),
    canal: "WhatsApp",
    status: f.status,
  };
  if (f.imovel.trim()) body["imovel"] = f.imovel.trim().slice(0, 200);
  if (/^\d{2}:\d{2}$/.test(f.horario)) body["horario_chegada"] = f.horario;
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.checkout)) body["checkout_em"] = rioIso(f.checkout, "11:00");
  const n = Number.parseInt(f.hospedes, 10);
  if (n >= 1 && n <= 50) body["hospedes"] = n;
  if (f.hospede_telefone.trim()) body["hospede_telefone"] = f.hospede_telefone.trim().slice(0, 40);
  if (f.observacoes.trim()) body["observacoes"] = f.observacoes.trim().slice(0, 2000);
  return body;
}

/** Calendar day in Rio (UTC-3, no daylight saving) for an ISO timestamp. */
export function rioDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

type ConvForForm = ConvForLink & {
  reservation_code: string | null;
  check_in: string | null;
  check_out: string | null;
};

export function demandFormFrom(conv: ConvForForm, recentIncoming: string[]): DemandForm {
  const owner = conv.channel === "whatsapp_proprietario";
  return {
    titulo: "",
    categoria: owner ? "proprietario" : "atendimento",
    prioridade: "media",
    descricao: recentIncoming.length
      ? `${owner ? "Proprietário" : "Hóspede"} disse:\n${recentIncoming.map((t) => `“${t.trim()}”`).join("\n")}`
      : "",
    imovel: conv.listing_name ?? "",
    hospede_nome: owner ? "" : (conv.contact_name ?? ""),
    hospede_telefone: conv.contact_phone ? `+${conv.contact_phone}` : "",
    codigo_reserva: conv.reservation_code ?? "",
  };
}

export function checkinFormFrom(conv: ConvForForm, now = new Date()): CheckinForm {
  return {
    hospede_nome: conv.contact_name ?? "",
    imovel: conv.listing_name ?? "",
    data: conv.check_in ? rioDate(conv.check_in) : rioDate(now),
    horario: "",
    checkout: conv.check_out ? rioDate(conv.check_out) : "",
    hospedes: "",
    hospede_telefone: conv.contact_phone ? `+${conv.contact_phone}` : "",
    observacoes: "",
    status: "previsto",
  };
}

/** How Suh Work finds the check-in whose documents arrived: Guesty reservations by confirmation code
 * (or guest name + check-in day when the chat has no code yet), WhatsApp guests by the check-in this
 * conversation registered. Owner chats have no check-in. */
export function docsPayload(
  conv: {
    id: string;
    channel: string;
    reservation_code: string | null;
    contact_name?: string | null;
    check_in?: string | null;
  },
  email: string | null,
): Record<string, unknown> | null {
  const by = email?.trim().toLowerCase() || undefined;
  const base: Record<string, unknown> = { recebido: true, ...(by ? { registrado_por_email: by } : {}) };
  if (conv.channel === "whatsapp_proprietario") return null;
  if (checkinViaApi(conv.channel)) return { ...base, id_externo: `talk:${conv.id}` };
  const code = conv.reservation_code?.trim();
  if (code) return { ...base, codigo_confirmacao: code };
  const name = conv.contact_name?.trim();
  if (name && conv.check_in) return { ...base, hospede_nome: name, data_checkin: rioDate(conv.check_in) };
  return null;
}
