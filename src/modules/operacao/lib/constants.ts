import { APP_URL } from "@/lib/app-url";
import type { Database } from "@/modules/operacao/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type DemandCategory = Database["public"]["Enums"]["demand_category"];
export type DemandStatus = Database["public"]["Enums"]["demand_status"];
export type DemandPriority = Database["public"]["Enums"]["demand_priority"];
export type ShiftKind = Database["public"]["Enums"]["shift_kind"];
export type CheckinStatus = Database["public"]["Enums"]["checkin_status"];
export type StaffTeam = Database["public"]["Enums"]["staff_team"];

export const ROLE_LABEL: Record<AppRole, string> = {
  master: "Master",
  supervisor: "Supervisor",
  operador: "Operador",
  estagiario: "Estagiário",
};

export const TEAM_LABEL: Record<StaffTeam, string> = {
  centro: "Centro",
  copacabana: "Copacabana",
};

export const TEAM_ORDER: StaffTeam[] = ["centro", "copacabana"];

export const CATEGORY_LABEL: Record<DemandCategory, string> = {
  atendimento: "Atendimento",
  manutencao: "Manutenção",
  utilidades: "Internet / Luz",
  proprietario: "Proprietário",
  mao_de_obra: "Mão de obra especializada",
  diversas: "Diversas",
};

export const CATEGORY_HINT: Record<DemandCategory, string> = {
  atendimento: "Hóspede, reserva, dúvidas",
  manutencao: "Reparos no imóvel",
  utilidades: "Internet, energia, água",
  proprietario: "Pedidos do proprietário",
  mao_de_obra: "Gasista, ar, eletricista…",
  diversas: "Outros assuntos",
};

export const CATEGORY_ORDER: DemandCategory[] = [
  "atendimento",
  "manutencao",
  "utilidades",
  "proprietario",
  "mao_de_obra",
  "diversas",
];

/** Specialties of the specialized-service providers (also the Mão de obra demand types). */
export const PROVIDER_SPECIALTIES = ["Gasista", "Ar-condicionado", "Eletricista", "Geladeira", "TV", "Outro"];

export const SUBCATEGORIES: Partial<Record<DemandCategory, string[]>> = {
  mao_de_obra: PROVIDER_SPECIALTIES,
  utilidades: ["Internet", "Luz", "Água", "Gás", "Outro"],
  manutencao: ["Hidráulica", "Elétrica", "Móveis", "Fechadura", "Pintura", "Outro"],
  atendimento: ["Check-in", "Check-out", "Reclamação", "Informação", "Outro"],
};

export const STATUS_LABEL: Record<DemandStatus, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  pendente: "Pendente",
  finalizada: "Finalizada",
};

export const PRIORITY_LABEL: Record<DemandPriority, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};

export type DemandOutcome = Database["public"]["Enums"]["demand_outcome"];

export const OUTCOME_LABEL: Record<DemandOutcome, string> = {
  atendida: "Demanda atendida",
  repassada_manutencao: "Repassada à manutenção",
  repassada_especializado: "Repassada ao atendimento especializado",
};

export const OUTCOME_ORDER: DemandOutcome[] = ["atendida", "repassada_manutencao", "repassada_especializado"];

/** Category of the new demand opened when a demand is forwarded; null = no new demand. */
export function outcomeTargetCategory(outcome: DemandOutcome): DemandCategory | null {
  if (outcome === "repassada_manutencao") return "manutencao";
  if (outcome === "repassada_especializado") return "mao_de_obra";
  return null;
}

type ForwardOutcome = Exclude<DemandOutcome, "atendida">;

/**
 * Where a demand can be forwarded to. Maintenance only goes up to specialized
 * service; specialized service is the end of the line.
 */
export function forwardOptions(category: DemandCategory): ForwardOutcome[] {
  if (category === "manutencao") return ["repassada_especializado"];
  if (category === "mao_de_obra") return [];
  return ["repassada_manutencao", "repassada_especializado"];
}

/** Ways a demand of this category can be finalized. */
export function finalizeOutcomes(category: DemandCategory): DemandOutcome[] {
  return ["atendida", ...forwardOptions(category)];
}

/** Atendimento, Proprietário and Manutenção can be forwarded right at the end of their registration. */
export function forwardOnRegister(category: DemandCategory): ForwardOutcome[] {
  return category === "atendimento" || category === "proprietario" || category === "manutencao"
    ? forwardOptions(category)
    : [];
}

/** Demands whose summary can be copied to WhatsApp. */
export function hasWhatsAppCopy(category: DemandCategory) {
  return category === "manutencao" || category === "mao_de_obra" || category === "proprietario";
}

/** Atendimento, maintenance and specialized jobs can carry photos (they follow forwarded demands). */
export function hasPhotos(category: DemandCategory) {
  return category === "atendimento" || category === "manutencao" || category === "mao_de_obra";
}

export const MAX_DEMAND_PHOTOS = 10;

/** Published address used in links shared outside the app (WhatsApp). */
export const PUBLIC_APP_URL = `${APP_URL}/operacao`;

/** Short, permanent link to one demand photo that opens without signing in. */
export function photoLink(photoId: string) {
  return `${APP_URL}/api/operacao/public/foto/${photoId}`;
}

/** AnjoHost's own stores, chosen instead of an apartment for maintenance jobs. */
export const STORE_LABEL: Record<StaffTeam, string> = {
  centro: "Loja Centro",
  copacabana: "Loja Copacabana",
};

/** Maintenance and specialized-service jobs can happen at a store instead of an apartment. */
export function hasStoreOption(category: DemandCategory) {
  return category === "manutencao" || category === "mao_de_obra";
}

/** Short label for the "transfer to" choice. */
export const FORWARD_SHORT_LABEL: Record<ForwardOutcome, string> = {
  repassada_manutencao: "Manutenção",
  repassada_especializado: "Manutenção especializada",
};

/** Specialized-service demands record who will do the job (name, company, mobile). */
export function hasProviderFields(category: DemandCategory) {
  return category === "mao_de_obra";
}

/** Brazilian mobile/landline: 10–13 digits once formatting is stripped. Empty is allowed. */
export function isValidPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 0 || (digits.length >= 10 && digits.length <= 13);
}

export type DemandAccess = Database["public"]["Enums"]["demand_access"];

/** How the team gets into the apartment for maintenance / specialized-service jobs. */
export const ACCESS_LABEL: Record<DemandAccess, string> = {
  sem_hospede: "Sem hóspede",
  com_hospede: "Com hóspede em reserva",
  entrada_autorizada: "Entrada autorizada",
  hora_marcada: "Hora marcada",
};

export const ACCESS_HINT: Record<DemandAccess, string> = {
  sem_hospede: "Imóvel livre, pode entrar",
  com_hospede: "Hóspede no imóvel, entrada a combinar",
  entrada_autorizada: "Hóspede aceitou entrada sem estar presente",
  hora_marcada: "Horário combinado com o hóspede",
};

export const ACCESS_ORDER: DemandAccess[] = ["sem_hospede", "com_hospede", "entrada_autorizada", "hora_marcada"];

/** Maintenance and specialized-service demands record how the apartment can be entered. */
export function hasAccessFields(category: DemandCategory) {
  return category === "manutencao" || category === "mao_de_obra";
}

/** Only "hora marcada" needs a date and time. */
export function needsAccessTime(access: DemandAccess | null | undefined) {
  return access === "hora_marcada";
}

/** A reservation is "staying now" between check-in and check-out. */
export function isStayingNow(checkinAt: string, checkoutAt: string | null, now: Date = new Date()) {
  const t = now.getTime();
  return new Date(checkinAt).getTime() <= t && (!checkoutAt || new Date(checkoutAt).getTime() > t);
}

export const CHECKIN_STATUS_LABEL: Record<CheckinStatus, string> = {
  previsto: "Previsto",
  realizado: "Realizado",
  atrasado: "Atrasado",
  problema: "Com problema",
  cancelado: "Cancelado",
};

/**
 * Operating hours as defined by AnjoHost (24h clock, local time).
 * One working day, 08h–22h; "night" exists only for old records.
 */
export const SHIFTS: Record<ShiftKind, { label: string; start: number; end: number }> = {
  day: { label: "Expediente", start: 8, end: 22 },
  night: { label: "Night (antigo)", start: 22, end: 10 },
};

const hh = (h: number) => `${String(h).padStart(2, "0")}h`;

export function shiftHoursLabel(kind: ShiftKind) {
  const s = SHIFTS[kind];
  return `${hh(s.start)}–${hh(s.end)}`;
}

/** AnjoHost runs a single working day, so every moment belongs to it. */
export function currentShift(_date: Date = new Date()): ShiftKind {
  return "day";
}

export type WorkPeriod = Database["public"]["Enums"]["work_period"];

/** Shift each operador/estagiário declares for the day at login. */
export const WORK_PERIODS: Record<WorkPeriod, { label: string; start: number; end: number }> = {
  manha: { label: "Manhã", start: 8, end: 15 },
  tarde: { label: "Tarde", start: 15, end: 22 },
  hibrido: { label: "Híbrido", start: 8, end: 22 },
};

export const WORK_PERIOD_ORDER: WorkPeriod[] = ["manha", "tarde", "hibrido"];

export function workPeriodLabel(p: WorkPeriod) {
  const w = WORK_PERIODS[p];
  return `${w.label} · ${hh(w.start)}–${hh(w.end)}`;
}

/** Only operators and interns declare their shift each day. */
export function needsDailyShift(role: AppRole | null | undefined) {
  return isFrontline(role);
}

/** Intermediate hours (interns and operators) must fall within this window. */
export const WORK_WINDOW = { start: 8, end: 22 } as const;

export const WORK_HOUR_OPTIONS = Array.from(
  { length: WORK_WINDOW.end - WORK_WINDOW.start + 1 },
  (_, i) => WORK_WINDOW.start + i,
);

export function isValidWorkHours(start: number | null, end: number | null) {
  if (start === null && end === null) return true;
  if (start === null || end === null) return false;
  return start >= WORK_WINDOW.start && end <= WORK_WINDOW.end && start < end;
}

/** No custom hours means the person follows the shift chosen each day. */
export function workHoursLabel(start: number | null | undefined, end: number | null | undefined) {
  if (start == null || end == null) return "Turno do dia";
  return `Intermediário · ${hh(start)}–${hh(end)}`;
}

export function isManager(role: AppRole | null | undefined) {
  return role === "master" || role === "supervisor";
}

/** Operators and interns: same permissions, split into teams, can have intermediate hours. */
export function isFrontline(role: AppRole | null | undefined) {
  return role === "operador" || role === "estagiario";
}

/** Roles a person may give when creating or changing an access. Master: all; Supervisor: operators and interns. */
export function assignableRoles(actor: AppRole | null | undefined): AppRole[] {
  if (actor === "master") return ["master", "supervisor", "operador", "estagiario"];
  if (actor === "supervisor") return ["operador", "estagiario"];
  return [];
}

/** Whether `actor` may change the access, e-mail and password of someone with role `target`. */
export function canManageRole(actor: AppRole | null | undefined, target: AppRole | null | undefined) {
  if (actor === "master") return true;
  if (actor === "supervisor") return isFrontline(target);
  return false;
}

// ---- Presence (who is using the app) ----
/** How often an open app reports that its user is active. */
export const PRESENCE_HEARTBEAT_MS = 60_000;
/** A user counts as "online agora" if seen within this window. */
export const ONLINE_WINDOW_MS = 3 * 60_000;

export type Presence = "online" | "recente" | "ausente" | "nunca";

/** online = seen in the last 3 min; recente = seen in the last 24h. */
export function presenceOf(lastSeen: string | null | undefined, now: number = Date.now()): Presence {
  if (!lastSeen) return "nunca";
  const diff = now - new Date(lastSeen).getTime();
  if (diff <= ONLINE_WINDOW_MS) return "online";
  if (diff <= 24 * 60 * 60_000) return "recente";
  return "ausente";
}
