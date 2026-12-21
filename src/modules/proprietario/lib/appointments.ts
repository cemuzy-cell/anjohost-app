// Agendamento de atendimento ao proprietário: horários publicados pelo master.
import { locale } from "@/lib/i18n";
export const SERVICES = {
  copacabana: { label: "Atendimento na loja de Copacabana", short: "Loja Copacabana", kind: "presencial" },
  carlos: { label: "Call com Carlos", short: "Call Carlos", kind: "call" },
  suellen: { label: "Call com Suellen", short: "Call Suellen", kind: "call" },
  alana: { label: "Call com Alana", short: "Call Alana", kind: "call" },
} as const;
export type Service = keyof typeof SERVICES;
export const SERVICE_KEYS = Object.keys(SERVICES) as Service[];

/** Quem recebe o aviso por e-mail quando um proprietário agenda ou cancela. */
const CARLOS = "cemuzy@gmail.com";
const SUELLEN = CARLOS; // definir equipe Anjo Host
const ALANA = CARLOS; // definir equipe Anjo Host
export const NOTIFY_RECIPIENTS: Record<Service, string[]> = {
  copacabana: [CARLOS, SUELLEN, ALANA],
  carlos: [CARLOS],
  suellen: [SUELLEN],
  alana: [ALANA],
};
export const notifyRecipients = (service: string): string[] => NOTIFY_RECIPIENTS[service as Service] ?? [];

export const TZ = "America/Sao_Paulo";

/** Data (AAAA-MM-DD) + hora (HH:MM) digitadas no horário de Brasília → instante ISO. */
export function slotStartISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}

/** "9:00, 10h30 14:00" → ["09:00","10:30","14:00"] (ordenado, sem repetidos). */
export function parseTimes(input: string): string[] {
  const out = new Set<string>();
  for (const raw of input.split(/[\s,;]+/)) {
    const m = raw.trim().match(/^(\d{1,2})(?:[:hH](\d{2})?)?$/);
    if (!m) continue;
    const h = Number(m[1]), min = Number(m[2] ?? 0);
    if (h > 23 || min > 59) continue;
    out.add(`${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  return [...out].sort();
}

export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit" });
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(locale(), { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
