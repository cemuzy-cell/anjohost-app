import { APP_URL } from "@/lib/app-url";
// Server-only call to AnjoHost CRM's lead API (shared key in ANJOHOST_CRM_API_KEY, sent as x-api-key).
import { CRM_URL, type CrmLeadBody } from "@/modules/atendimento/lib/crm-links";

export type CrmLeadResult = { ok: true; id: string | null; situacao: "criado" | "ja_existia" } | { ok: false; erro: string };

const NOT_READY = "A entrada de leads do Anjo Host CRM ainda não está publicada. Publique o CRM para ativar.";

export async function postCrmLead(body: CrmLeadBody): Promise<CrmLeadResult> {
  const key = process.env["ANJOHOST_CRM_API_KEY"];
  if (!key) return { ok: false, erro: "A chave do Anjo Host CRM não está configurada." };
  let res: Response;
  try {
    res = await fetch(`${APP_URL}/api/crm/public/v1/leads`, {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { ok: false, erro: "O Anjo Host CRM não respondeu. Tente de novo." };
  }
  const text = await res.text();
  let json: { ok?: boolean; criado?: unknown; lead?: { id?: unknown } | null; erro?: unknown } | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!json || typeof json !== "object") {
    console.error(`[crm] resposta inesperada ${res.status}`);
    return { ok: false, erro: res.status === 404 || res.status === 406 ? NOT_READY : `O Anjo Host CRM respondeu ${res.status}.` };
  }
  if (res.status === 401) return { ok: false, erro: "O Anjo Host CRM recusou a chave. Confira se a mesma chave está salva nos dois apps." };
  if (res.status === 503 && json.erro === "API não configurada") return { ok: false, erro: "A entrada de leads ainda não foi ativada no Anjo Host CRM." };
  if (!res.ok || !json.ok) {
    console.error(`[crm] erro ${res.status}: ${typeof json.erro === "string" ? json.erro : ""}`);
    return { ok: false, erro: typeof json.erro === "string" ? `Anjo Host CRM: ${json.erro}` : `O Anjo Host CRM respondeu ${res.status}.` };
  }
  return {
    ok: true,
    id: json.lead && typeof json.lead.id === "string" ? json.lead.id : null,
    situacao: json.criado === false ? "ja_existia" : "criado",
  };
}
