/** Calendar date (YYYY-MM-DD) in AnjoHost's local time, Rio de Janeiro. */
export function localDateKey(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

/** A reservation made on the same local day as its check-in (last-minute booking). */
export function isSameDayBooking(bookedAt: string | null | undefined, checkinAt: string) {
  if (!bookedAt) return false;
  return localDateKey(bookedAt) === localDateKey(checkinAt);
}

/** Guest-informed arrival time, "HH:MM" 24h. */
export function isValidArrivalTime(value: string) {
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

/** "YYYY-MM-DDTHH:mm" typed in Rio local time -> ISO instant. Null when invalid. */
export function rioInputToIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO instant -> "YYYY-MM-DDTHH:mm" in Rio local time (for datetime inputs). */
export function isoToRioInput(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

/** ISO instant -> "dd/MM HH:mm" in Rio local time. */
export function formatRio(iso: string) {
  const v = isoToRioInput(iso);
  return `${v.slice(8, 10)}/${v.slice(5, 7)} ${v.slice(11, 16)}`;
}

/**
 * Door-code (senha) step of a reservation. The code is sent only after the
 * guest's documents arrive, then the team confirms the guest received it.
 */
export type CodeStep = "aguardando_documentos" | "enviar" | "aguardando_recebimento" | "recebida";

export function codeStep(c: { docs_sent: boolean; code_sent: boolean; code_received: boolean }): CodeStep {
  if (c.code_received) return "recebida";
  if (c.code_sent) return "aguardando_recebimento";
  if (!c.docs_sent) return "aguardando_documentos";
  return "enviar";
}
