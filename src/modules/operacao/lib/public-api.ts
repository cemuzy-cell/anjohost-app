import { z } from "zod";
import { normalizeGuestPhone } from "@/modules/operacao/lib/phone";
import type { Database } from "@/modules/operacao/integrations/supabase/types";

type CheckinInsert = Database["public"]["Tables"]["checkins"]["Insert"];

/**
 * Public API used by other apps (e.g. another Lovable app) to register demands and
 * check-ins here. Field names are in Portuguese so the integration reads naturally.
 * Pure validation/mapping only — the route handlers do auth and database writes.
 */

export const MAX_ITEMS_PER_REQUEST = 100;

const text = (max: number) => z.string().trim().max(max);
const isoDate = z.string().datetime({ offset: true });

export const demandInputSchema = z
  .object({
    id_externo: text(200).min(1).optional(),
    titulo: text(200).min(1),
    categoria: z.enum(["atendimento", "manutencao", "utilidades", "proprietario", "mao_de_obra", "diversas"]),
    tipo: text(120).optional(),
    descricao: text(4000).optional(),
    prioridade: z.enum(["baixa", "media", "alta", "urgente"]).optional(),
    imovel: text(200).optional(),
    hospede_nome: text(200).optional(),
    hospede_telefone: text(40).optional(),
    codigo_reserva: text(120).optional(),
    status: z.enum(["aberta", "pendente", "finalizada"]).optional(),
    motivo_pendencia: text(2000).optional(),
    resultado: text(4000).optional(),
    registrado_por_email: z.string().trim().toLowerCase().email().optional(),
    registrado_em: isoDate.optional(),
    finalizado_em: isoDate.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.status === "pendente" && !d.motivo_pendencia) {
      ctx.addIssue({ code: "custom", path: ["motivo_pendencia"], message: "Obrigatório quando status = pendente" });
    }
    if (d.status === "finalizada" && !d.resultado) {
      ctx.addIssue({ code: "custom", path: ["resultado"], message: "Obrigatório quando status = finalizada" });
    }
  });

export const checkinInputSchema = z
  .object({
    id_externo: text(200).min(1).optional(),
    hospede_nome: text(200).min(1),
    imovel: text(200).optional(),
    checkin_em: isoDate,
    checkout_em: isoDate.optional(),
    hospedes: z.number().int().min(1).max(50).optional(),
    hospede_telefone: text(40).optional(),
    codigo_confirmacao: text(120).optional(),
    canal: text(80).optional(),
    horario_chegada: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM")
      .optional(),
    observacoes: text(2000).optional(),
    status: z.enum(["previsto", "realizado", "atrasado", "problema", "cancelado"]).optional(),
  })
  .strict();

export type DemandInput = z.infer<typeof demandInputSchema>;
export type CheckinInput = z.infer<typeof checkinInputSchema>;

/** Accepts one object, an array, or `{ itens: [...] }`; returns the list of raw items. */
export function readItems(body: unknown): unknown[] | null {
  if (Array.isArray(body)) return body;
  if (body && typeof body === "object") {
    const itens = (body as { itens?: unknown }).itens;
    if (Array.isArray(itens)) return itens;
    return [body];
  }
  return null;
}

/** Brazilian numbers sent without country code ("21 98765-4321") get +55. */
export function apiPhone(raw: string | undefined) {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  const withCountry = !raw.trim().startsWith("+") && (digits.length === 10 || digits.length === 11) ? `55${digits}` : digits;
  return normalizeGuestPhone(withCountry);
}

/** Prefix keeps API ids apart from Guesty ids (`guesty:`) in the same column. */
export const apiExternalId = (id: string | undefined) => (id ? `api:${id}` : null);

export function demandRow(d: DemandInput, createdBy: string) {
  const status = d.status ?? "aberta";
  const createdAt = d.registrado_em ?? new Date().toISOString();
  return {
    external_id: apiExternalId(d.id_externo),
    title: d.titulo,
    category: d.categoria,
    subcategory: d.tipo || null,
    description: d.descricao ?? "",
    priority: d.prioridade ?? "media",
    property: d.imovel ?? "",
    guest_name: d.hospede_nome || null,
    guest_phone: apiPhone(d.hospede_telefone),
    reservation_code: d.codigo_reserva || null,
    status,
    pending_reason: status === "pendente" ? (d.motivo_pendencia ?? null) : null,
    result: status === "finalizada" ? (d.resultado ?? null) : null,
    outcome: status === "finalizada" ? ("atendida" as const) : null,
    finalized_at: status === "finalizada" ? (d.finalizado_em ?? createdAt) : null,
    finalized_by: status === "finalizada" ? createdBy : null,
    created_by: createdBy,
    created_at: createdAt,
  };
}

/**
 * Only fields the caller actually sent are written, so re-sending a check-in
 * (same id_externo) never clears what the team marked here.
 */
export function checkinRow(c: CheckinInput) {
  const row: CheckinInsert = {
    guest_name: c.hospede_nome,
    checkin_at: c.checkin_em,
    source: "api",
  };
  if (c.imovel !== undefined) row.property = c.imovel;
  if (c.checkout_em !== undefined) row.checkout_at = c.checkout_em;
  if (c.hospedes !== undefined) row.guests_count = c.hospedes;
  if (c.hospede_telefone !== undefined) row.guest_phone = apiPhone(c.hospede_telefone);
  if (c.codigo_confirmacao !== undefined) row.confirmation_code = c.codigo_confirmacao;
  if (c.canal !== undefined) row.channel = c.canal;
  if (c.horario_chegada !== undefined) row.guest_arrival_time = c.horario_chegada;
  if (c.observacoes !== undefined) row.notes = c.observacoes;
  if (c.status !== undefined) row.status = c.status;
  return row;
}

export function formatZodError(error: z.ZodError) {
  return error.issues.map((i) => `${i.path.join(".") || "item"}: ${i.message}`).join("; ");
}
