import type { Demand } from "@/modules/operacao/lib/data";
import { ACCESS_HINT, ACCESS_LABEL, CATEGORY_LABEL, OUTCOME_LABEL, PRIORITY_LABEL, STATUS_LABEL } from "@/modules/operacao/lib/constants";
import { formatRio } from "@/modules/operacao/lib/checkin-rules";

type DemandForText = Pick<
  Demand,
  | "code"
  | "title"
  | "description"
  | "category"
  | "subcategory"
  | "property"
  | "guest_name"
  | "reservation_code"
  | "priority"
  | "status"
  | "access_mode"
  | "access_at"
  | "provider_name"
  | "provider_company"
  | "provider_phone"
  | "result"
  | "outcome"
> & { store?: Demand["store"] };

/** WhatsApp-ready summary of a demand (uses *bold*, one field per line). Photo links go at the end. */
export function demandWhatsAppText(d: DemandForText, photoLinks: string[] = []): string {
  const lines: string[] = [`*Anjo Host · Demanda #${d.code} — ${CATEGORY_LABEL[d.category]}*`];
  const add = (label: string, value: string | null | undefined) => {
    const v = (value ?? "").trim();
    if (v) lines.push(`*${label}:* ${v}`);
  };

  add("Título", d.title);
  add("Tipo", d.subcategory);
  add(d.store ? "Local" : "Apartamento", d.property);
  add("Hóspede", [d.guest_name, d.reservation_code ? `reserva ${d.reservation_code}` : ""].filter(Boolean).join(" · "));
  if (d.access_mode) {
    add(
      "Acesso",
      d.access_mode === "hora_marcada" && d.access_at
        ? `${ACCESS_LABEL[d.access_mode]} · ${formatRio(d.access_at)}`
        : `${ACCESS_LABEL[d.access_mode]} (${ACCESS_HINT[d.access_mode]})`,
    );
  }
  add("Prioridade", PRIORITY_LABEL[d.priority]);
  add("Profissional", [d.provider_name, d.provider_company, d.provider_phone].filter(Boolean).join(" · "));
  if (d.description?.trim()) lines.push("", `*Descrição:*`, d.description.trim());
  lines.push("", `*Status:* ${STATUS_LABEL[d.status]}${d.outcome ? ` · ${OUTCOME_LABEL[d.outcome]}` : ""}`);
  if (d.result?.trim()) lines.push(`*Resultado:* ${d.result.trim()}`);
  if (photoLinks.length) {
    lines.push("", `*Fotos (${photoLinks.length}):*`, ...photoLinks.map((url, i) => `${i + 1}. ${url}`));
  }
  return lines.join("\n");
}
