import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { calculadoraContatoSchema, calculadoraLead } from "./calculadora";
import { receberCalculadora } from "./calculadora-webhook.server";

const contact = { contato_id: "2ee644ac-ddad-42eb-98bd-c80838d8474a", nome: "Contato de teste", email: "Teste@example.com", telefone: "+5521999999999", cep: "22020-001", endereco: "Rua de teste, 10, Copacabana", complemento: "Apto 101", cidade: "Rio de Janeiro/RJ" };
const key = "test-only-fixture-not-a-real-credential";
const now = 1_800_000_000_000;
function request(input: unknown = contact, timestamp = String(now / 1000), signedKey = key) {
  const body = JSON.stringify(input);
  return new Request("http://localhost/api/public/leads-calculadora", { method: "POST", body, headers: { "content-type": "application/json", "x-calculadora-timestamp": timestamp, "x-calculadora-signature": `sha256=${createHmac("sha256", signedKey).update(`${timestamp}.${body}`).digest("hex")}` } });
}
describe("Contatos da calculadora", () => {
  it("cria novos leads com origem Calculadora", () => {
    expect(calculadoraLead(calculadoraContatoSchema.parse(contact))).toMatchObject({ origem: "Calculadora", etapa: "novo", proprietario: "Contato de teste", email: "teste@example.com", celular: "+5521999999999", calculadora_contato_id: contact.contato_id });
  });
  it("preserva endereço, complemento, cidade e CEP", () => {
    expect(calculadoraLead(calculadoraContatoSchema.parse(contact)).endereco_completo).toBe("Rua de teste, 10, Copacabana · Apto 101 · Rio de Janeiro/RJ · CEP 22020-001");
  });
  it("aceita envio assinado sem devolver dados pessoais", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const response = await receberCalculadora(request(), key, save, now);
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ ok: true }); expect(save).toHaveBeenCalledOnce();
  });
  it("recusa assinatura inválida antes de gravar", async () => {
    const save = vi.fn();
    expect((await receberCalculadora(request(contact, String(now / 1000), "wrong-test-key"), key, save, now)).status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });
  it("recusa envio expirado", async () => {
    const save = vi.fn();
    expect((await receberCalculadora(request(contact, String(now / 1000 - 301)), key, save, now)).status).toBe(401); expect(save).not.toHaveBeenCalled();
  });
  it.each([ { ...contact, email: "invalido" }, { ...contact, endereco: "" }, { ...contact, telefone: "123" }, { ...contact, etapa: "concluido" } ])("recusa dados inválidos ou campos de controle", async (input) => {
    const save = vi.fn();
    expect((await receberCalculadora(request(input), key, save, now)).status).toBe(400); expect(save).not.toHaveBeenCalled();
  });
  it("não grava quando a chave não está configurada", async () => {
    const save = vi.fn(); expect((await receberCalculadora(request(), undefined, save, now)).status).toBe(503); expect(save).not.toHaveBeenCalled();
  });
});