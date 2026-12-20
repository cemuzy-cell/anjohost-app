import { APP_URL } from "@/lib/app-url";
// Rules for sending a WhatsApp Proprietário contact to AnjoHost CRM as a new lead.
// Shared by the dialog and the server function; covered by src/test/crm-links.test.ts.

export const CRM_URL = `${APP_URL}/crm`;

/** Same lead types the CRM uses (its lead_tipo enum). */
export const CRM_LEAD_TIPOS = [
  { id: "captacao_temporada", label: "Captação temporada" },
  { id: "captacao_venda", label: "Captação venda" },
  { id: "anuncio_venda", label: "Anúncio de venda" },
] as const;
export type CrmLeadTipo = (typeof CRM_LEAD_TIPOS)[number]["id"];

export const CRM_NO_BAIRRO = "Não informado";

type ConvForCrm = { channel: string; is_group?: boolean | null; contact_name: string | null; contact_phone: string | null };

/** Only single contacts of the WhatsApp Proprietário tab become CRM leads (groups have no single owner). */
export function canSendToCrm(conv: ConvForCrm): boolean {
  return conv.channel === "whatsapp_proprietario" && !conv.is_group;
}

export type CrmLeadForm = {
  tipo: CrmLeadTipo;
  proprietario: string;
  celular: string;
  email: string;
  bairro: string;
  endereco_completo: string;
  observacoes: string;
};

export function crmLeadFormFrom(conv: ConvForCrm, recentIncoming: string[]): CrmLeadForm {
  return {
    tipo: "captacao_temporada",
    proprietario: (conv.contact_name ?? "").trim(),
    celular: conv.contact_phone ? `+${conv.contact_phone}` : "",
    email: "",
    bairro: "",
    endereco_completo: "",
    observacoes: recentIncoming.length
      ? `Proprietário disse no WhatsApp:\n${recentIncoming.map((t) => `“${t.trim()}”`).join("\n")}`
      : "",
  };
}

/** Problem with the form, in plain Portuguese, or null when it can be sent. */
export function crmLeadProblem(form: CrmLeadForm): string | null {
  if (form.proprietario.trim().length < 2) return "Informe o nome do proprietário.";
  const digits = form.celular.replace(/\D/g, "").length;
  if (digits < 10 || digits > 15) return "Informe um celular válido, com DDD (10 a 15 números).";
  const email = form.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "E-mail inválido.";
  return null;
}

/**
 * Body sent to the CRM's v1 leads API, which accepts only these fields (extra fields are refused).
 * The CRM never duplicates: if the phone is already a lead, nothing is created. Address goes inside the notes.
 */
export type CrmLeadBody = {
  nome: string;
  telefone: string;
  bairro: string;
  tipo: CrmLeadTipo;
  email?: string;
  observacoes?: string;
  atendente?: string;
};

export function crmLeadPayload(form: CrmLeadForm, atendente: string | null): CrmLeadBody {
  const endereco = form.endereco_completo.trim();
  const notas = [endereco ? `Endereço: ${endereco}` : "", form.observacoes.trim()].filter(Boolean).join("\n\n");
  const body: CrmLeadBody = {
    nome: form.proprietario.trim().slice(0, 120),
    telefone: form.celular.trim().slice(0, 30),
    bairro: (form.bairro.trim() || CRM_NO_BAIRRO).slice(0, 80),
    tipo: form.tipo,
  };
  const email = form.email.trim();
  if (email) body.email = email.slice(0, 255);
  if (notas) body.observacoes = notas.slice(0, 2000);
  const quem = atendente?.trim().slice(0, 80);
  if (quem) body.atendente = quem;
  return body;
}
