import { describe, expect, it } from "vitest";
import { AGENTE_PADRAO, interpretar, montarContexto, podeLiberarAcesso } from "./agente";
import type { Reserva } from "./hospedagem";

const r: Reserva = { id: "b1", listing_id: "l1", guest_name: "Ana Souza", phone: null, email: null, guests: 2, channel: "airbnb", check_in: "2027-01-10", check_out: "2027-01-13", total: 900, valor_pago: 900, status: "confirmada", ota_code: null, hora_entrada: null, hora_saida: null, guia_token: "t", created_at: "2027-01-01" };
const im = { id: "l1", name: "Apto Copa 301", hora_entrada_padrao: "15:00", hora_saida_padrao: "11:00", guia: { acesso: "Cofre 1234", wifi_rede: "Copa", wifi_senha: "abc" } };
const base = { reserva: r, imovel: im, politica: null, extras: [], conhecimento: [{ id: "k", listing_id: null, pergunta: "Pet?", resposta: "Não aceitamos.", ativo: true }], linkGuia: null };

describe("agente", () => {
  it("so libera acesso do dia da entrada ate a saida", () => {
    expect(podeLiberarAcesso(r, "2027-01-09", AGENTE_PADRAO)).toBe(false);
    expect(podeLiberarAcesso(r, "2027-01-10", AGENTE_PADRAO)).toBe(true);
    expect(podeLiberarAcesso(r, "2027-01-13", AGENTE_PADRAO)).toBe(true);
    expect(podeLiberarAcesso(r, "2027-01-14", AGENTE_PADRAO)).toBe(false);
    expect(podeLiberarAcesso(r, "2027-01-10", { ...AGENTE_PADRAO, liberar_acesso_no_dia: false })).toBe(false);
  });
  it("esconde a senha antes da entrada e mostra no dia", () => {
    const antes = montarContexto({ ...base, hoje: "2027-01-05" }, AGENTE_PADRAO);
    expect(antes).not.toContain("Cofre 1234");
    expect(antes).toContain("NÃO podem ser enviadas");
    expect(antes).toContain("Wi-Fi");
    expect(antes).toContain("Não aceitamos.");
    expect(montarContexto({ ...base, hoje: "2027-01-10" }, AGENTE_PADRAO)).toContain("Cofre 1234");
  });
  it("interpreta o JSON mesmo com texto em volta", () => {
    const x = interpretar('Claro:\n{"sugestoes":["Oi!","Olá, tudo bem?"],"observacao":"","urgencia":"alta","sentimento":"negativo","assunto":"Vazamento","tarefa":{"titulo":"Ver vazamento","tipo":"manutencao"}}');
    expect(x?.sugestoes).toHaveLength(2);
    expect(x?.urgencia).toBe("alta");
    expect(x?.tarefa?.tipo).toBe("manutencao");
    expect(interpretar("sem json")).toBeNull();
    expect(interpretar('{"sugestoes":[],"urgencia":"x"}')).toBeNull();
    expect(interpretar('{"sugestoes":["a"],"urgencia":"x","tarefa":null}')?.urgencia).toBe("nenhuma");
  });
});

import { dicasDoBairro } from "./agente";
describe("dicasDoBairro", () => {
  it("aceita lista, texto e valores inválidos", () => {
    expect(dicasDoBairro([{ nome: "Padaria", tipo: "Café" }])).toBe("Padaria (Café)");
    expect(dicasDoBairro("Praia a 2 quadras")).toBe("Praia a 2 quadras");
    expect(dicasDoBairro({ nome: "x" })).toBe("");
    expect(dicasDoBairro(null)).toBe("");
  });
});
