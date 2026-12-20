import { APP_URL } from "@/lib/app-url";
// Server-only calls to the AnjoHost Work Day & Night public API (key in OPERACAO_API_KEY).
import { OPERACAO_URL } from "@/modules/atendimento/lib/operacao-links";

type ApiItemResult = { ok: boolean; id?: string; codigo?: number; situacao?: string; erro?: string };
type ApiJson = { ok?: boolean; erro?: string; resultados?: ApiItemResult[]; [k: string]: unknown };

const NOT_PUBLISHED = "A API do Operação Dia e Noite ainda não está publicada. Publique aquele app para ativar.";

async function call(path: string, body: Record<string, unknown>): Promise<{ status: number; json: ApiJson | null } | { erro: string }> {
  const key = process.env["OPERACAO_API_KEY"];
  if (!key) return { erro: "A chave do Operação Dia e Noite não está configurada." };
  let res: Response;
  try {
    res = await fetch(`${APP_URL}/api/operacao/public/v1/${path}`, {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { erro: "O Operação Dia e Noite não respondeu. Tente de novo." };
  }
  const text = await res.text();
  let json: ApiJson | null = null;
  try {
    json = JSON.parse(text) as ApiJson;
  } catch {
    json = null;
  }
  // Unknown route there: 406 (asked for JSON) or a 404 that is not one of its own JSON answers.
  if (res.status === 406 || (res.status === 404 && (!json || !("ok" in json)))) return { erro: NOT_PUBLISHED };
  if (res.status === 401) return { erro: "O Operação Dia e Noite recusou a chave da API." };
  if (res.status === 503) return { erro: "A API ainda não foi ativada no Operação Dia e Noite." };
  // An HTML 404/406 means the route does not exist there yet; a JSON 404 is a real "not found".
  if (!json) return { erro: res.status === 404 || res.status === 406 ? NOT_PUBLISHED : `O Operação Dia e Noite respondeu ${res.status}.` };
  return { status: res.status, json };
}

export async function postOperacao(path: "demandas" | "checkins", item: Record<string, unknown>): Promise<ApiItemResult> {
  const r = await call(path, item);
  if ("erro" in r) return { ok: false, erro: r.erro };
  const first = r.json?.resultados?.[0];
  if (first) return first;
  return { ok: false, erro: r.json?.erro ?? `O Operação Dia e Noite respondeu ${r.status}` };
}

/** Marks the guest's documents as received on the matching check-in (endpoint added in Operação for this). */
export async function postOperacaoDocs(body: Record<string, unknown>): Promise<{ ok: true; hospede?: string | undefined } | { ok: false; erro: string }> {
  const r = await call("documentos-checkin", body);
  if ("erro" in r) return { ok: false, erro: r.erro };
  if (r.status === 404) return { ok: false, erro: r.json?.erro ?? "Check-in não encontrado no Operação Dia e Noite." };
  if (!r.json?.ok) return { ok: false, erro: r.json?.erro ?? `O Operação Dia e Noite respondeu ${r.status}` };
  return { ok: true, hospede: typeof r.json["hospede"] === "string" ? (r.json["hospede"] as string) : undefined };
}
