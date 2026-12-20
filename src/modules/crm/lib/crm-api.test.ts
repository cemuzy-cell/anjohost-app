import { describe, expect, it, vi } from "vitest";
import { atenderLeadsApi, type CrmDeps } from "./crm-api.server";
import type { LeadEncontrado } from "./crm-api";

const key = "test-only-fixture-not-a-real-credential";
const lead: LeadEncontrado = { id: "11111111-1111-1111-1111-111111111111", proprietario: "Maria", etapa: "em_contato", tipo: "captacao_temporada", origem: "Talkguest", responsavel: "Carol", criado_em: "2026-10-01T00:00:00Z", atualizado_em: "2026-10-02T00:00:00Z" };

function deps(found: LeadEncontrado[] = [], criado = true): CrmDeps {
  return { buscar: vi.fn().mockResolvedValue(found), registrar: vi.fn().mockResolvedValue({ id: lead.id, criado }) };
}
const get = (tel: string, k = key) => new Request(`http://localhost/api/public/v1/leads?telefone=${encodeURIComponent(tel)}`, { headers: { "x-api-key": k } });
const post = (body: unknown, k = key) => new Request("http://localhost/api/public/v1/leads", { method: "POST", body: JSON.stringify(body), headers: { "x-api-key": k, "content-type": "application/json" } });

describe("API de leads para o Talkguest", () => {
  it("recusa chave errada sem consultar o banco", async () => {
    const d = deps([lead]);
    expect((await atenderLeadsApi(get("+5521995987249", "errada"), key, d)).status).toBe(401);
    expect(d.buscar).not.toHaveBeenCalled();
  });
  it("não funciona sem chave configurada", async () => {
    expect((await atenderLeadsApi(get("+5521995987249"), undefined, deps())).status).toBe(503);
  });
  it("mostra a etapa e o responsável do lead encontrado pelo telefone", async () => {
    const body = await (await atenderLeadsApi(get("+5521995987249"), key, deps([lead]))).json();
    expect(body).toMatchObject({ encontrado: true, leads: [{ nome: "Maria", etapa_nome: "Em contato", responsavel: "Carol" }] });
  });
  it("cria lead novo pela conversa", async () => {
    const d = deps([lead], true);
    const res = await atenderLeadsApi(post({ nome: "Maria", telefone: "+5521995987249" }), key, d);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ criado: true });
    expect(d.registrar).toHaveBeenCalledWith(expect.objectContaining({ tipo: "captacao_temporada", email: null }));
  });
  it("não duplica quando o telefone já é lead", async () => {
    const res = await atenderLeadsApi(post({ nome: "Maria", telefone: "21 99598-7249" }), key, deps([lead], false));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ criado: false, lead: { etapa: "em_contato" } });
  });
  it("não aceita mudar etapa ou origem pelo Talkguest", async () => {
    const d = deps();
    expect((await atenderLeadsApi(post({ nome: "Maria", telefone: "+5521995987249", etapa: "concluido" }), key, d)).status).toBe(400);
    expect((await atenderLeadsApi(post({ nome: "Maria", telefone: "+5521995987249", origem: "Site" }), key, d)).status).toBe(400);
    expect(d.registrar).not.toHaveBeenCalled();
  });
});
