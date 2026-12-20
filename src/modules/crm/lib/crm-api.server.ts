import { createHash, timingSafeEqual } from "node:crypto";
import { leadExternoSchema, leadResposta, telefoneSchema, type LeadEncontrado, type LeadExterno } from "./crm-api";

export type CrmDeps = {
  buscar: (telefone: string) => Promise<LeadEncontrado[]>;
  registrar: (lead: LeadExterno) => Promise<{ id: string; criado: boolean }>;
};

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const erro = (status: number, mensagem: string) => json(status, { ok: false, erro: mensagem });

function chaveValida(request: Request, secret: string) {
  const recebida = request.headers.get("x-api-key") ?? "";
  if (!recebida) return false;
  const a = createHash("sha256").update(recebida).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

async function lerCorpo(request: Request): Promise<string | Response> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return erro(415, "Envie JSON");
  const reader = request.body?.getReader();
  if (!reader) return erro(400, "Corpo vazio");
  const partes: Uint8Array[] = [];
  let tamanho = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    tamanho += value.byteLength;
    if (tamanho > 16_384) { await reader.cancel(); return erro(413, "Corpo grande demais"); }
    partes.push(value);
  }
  const bytes = new Uint8Array(tamanho);
  let pos = 0;
  for (const p of partes) { bytes.set(p, pos); pos += p.byteLength; }
  return new TextDecoder().decode(bytes);
}

/** API v1 dos leads: GET procura pelo telefone; POST cria o lead se o telefone ainda não existir. */
export async function atenderLeadsApi(request: Request, secret: string | undefined, deps: CrmDeps) {
  if (!secret) return erro(503, "API não configurada");
  if (!chaveValida(request, secret)) return erro(401, "Chave de API inválida");
  const crmUrl = `${new URL(request.url).origin}/crm/leads`;

  if (request.method === "GET") {
    const telefone = telefoneSchema.safeParse(new URL(request.url).searchParams.get("telefone") ?? "");
    if (!telefone.success) return erro(400, "Informe um telefone válido");
    try {
      const leads = (await deps.buscar(telefone.data)).map(leadResposta);
      return json(200, { ok: true, encontrado: leads.length > 0, leads, crm_url: crmUrl });
    } catch {
      return erro(503, "CRM indisponível");
    }
  }

  if (request.method === "POST") {
    const corpo = await lerCorpo(request);
    if (corpo instanceof Response) return corpo;
    let input: unknown;
    try { input = JSON.parse(corpo); } catch { return erro(400, "JSON inválido"); }
    const parsed = leadExternoSchema.safeParse(input);
    if (!parsed.success) return erro(400, parsed.error.issues[0]?.message ?? "Dados inválidos");
    try {
      const { id, criado } = await deps.registrar(parsed.data);
      const lead = (await deps.buscar(parsed.data.telefone)).find((l) => l.id === id);
      return json(criado ? 201 : 200, { ok: true, criado, lead: lead ? leadResposta(lead) : { id }, crm_url: crmUrl });
    } catch {
      return erro(503, "CRM indisponível");
    }
  }

  return erro(405, "Método não permitido");
}
