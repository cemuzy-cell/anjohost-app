import { describe, expect, it } from "vitest";
import { canSendToCrm, crmLeadFormFrom, crmLeadPayload, crmLeadProblem } from "@/modules/atendimento/lib/crm-links";

const owner = { channel: "whatsapp_proprietario", is_group: false, contact_name: "Lapa 20 - Elber", contact_phone: "5521999998888" };

describe("send owner contact to Anjo Host CRM", () => {
  it("only single WhatsApp Proprietário contacts can become leads", () => {
    expect(canSendToCrm(owner)).toBe(true);
    expect(canSendToCrm({ ...owner, is_group: true })).toBe(false);
    expect(canSendToCrm({ ...owner, channel: "whatsapp_hospede" })).toBe(false);
    expect(canSendToCrm({ ...owner, channel: "airbnb" })).toBe(false);
  });

  it("form starts with the contact name and phone", () => {
    const f = crmLeadFormFrom(owner, ["Quero alugar meu apê"]);
    expect(f.proprietario).toBe("Lapa 20 - Elber");
    expect(f.celular).toBe("+5521999998888");
    expect(f.observacoes).toContain("Quero alugar meu apê");
  });

  it("sends only the fields the CRM accepts, with name and phone", () => {
    const p = crmLeadPayload({ ...crmLeadFormFrom(owner, []), endereco_completo: "Rua X, 10" }, "Carol");
    expect(Object.keys(p).sort()).toEqual(["atendente", "bairro", "nome", "observacoes", "telefone", "tipo"]);
    expect(p.nome).toBe("Lapa 20 - Elber");
    expect(p.telefone).toBe("+5521999998888");
    expect(p.observacoes).toBe("Endereço: Rua X, 10");
  });

  it("blank neighbourhood is sent as Não informado; empty e-mail is left out", () => {
    const p = crmLeadPayload(crmLeadFormFrom(owner, []), "Carol");
    expect(p.bairro).toBe("Não informado");
    expect(p.atendente).toBe("Carol");
    expect("email" in p).toBe(false);
  });

  it("attendant name is cut to the CRM's 80-character limit", () => {
    expect(crmLeadPayload(crmLeadFormFrom(owner, []), "A".repeat(100)).atendente).toHaveLength(80);
  });

  it("name and a phone with 10 to 15 digits are required; e-mail must be valid when filled", () => {
    const f = crmLeadFormFrom(owner, []);
    expect(crmLeadProblem(f)).toBeNull();
    expect(crmLeadProblem({ ...f, proprietario: " " })).not.toBeNull();
    expect(crmLeadProblem({ ...f, celular: "123456789" })).not.toBeNull();
    expect(crmLeadProblem({ ...f, celular: "+55 21 99999-8888" })).toBeNull();
    expect(crmLeadProblem({ ...f, email: "sem-arroba" })).not.toBeNull();
  });
});
