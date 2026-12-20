import type { Demand } from "@/modules/operacao/lib/data";

/** Fields anyone can change on a demand after it is registered, with the name shown in the history. */
export const EDITABLE_FIELDS = {
  category: "categoria",
  subcategory: "tipo",
  title: "título",
  description: "descrição",
  priority: "prioridade",
  shift: "turno",
  property: "local",
  store: "loja",
  listing_id: "apartamento",
  guest_name: "hóspede",
  guest_phone: "telefone do hóspede",
  reservation_code: "reserva",
  access_mode: "acesso ao imóvel",
  access_at: "horário marcado",
  provider_name: "profissional",
  provider_company: "empresa do profissional",
  provider_phone: "celular do profissional",
} as const satisfies Partial<Record<keyof Demand, string>>;

export type EditableField = keyof typeof EDITABLE_FIELDS;

const norm = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? v : t;
  }
  return typeof v === "string" ? v.trim() : v;
};

/** Labels of the fields that actually changed (empty when nothing changed). */
export function demandChanges(
  before: Partial<Record<EditableField, unknown>>,
  after: Partial<Record<EditableField, unknown>>,
): string[] {
  const out: string[] = [];
  for (const key of Object.keys(EDITABLE_FIELDS) as EditableField[]) {
    if (!(key in after)) continue;
    if (norm(before[key]) !== norm(after[key])) out.push(EDITABLE_FIELDS[key]);
  }
  // Choosing another apartment changes both its id and name; say it once.
  if (out.includes("apartamento") && out.includes("local")) out.splice(out.indexOf("local"), 1);
  return out;
}

/** A finalized demand is closed; everything else can still be changed by the team. */
export function canEditDemand(status: Demand["status"]) {
  return status !== "finalizada";
}
