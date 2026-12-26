import { describe, expect, it } from "vitest";
import { agenteDeveResponder, historicoParaIa, instrucoesWhatsapp, interpretarDecisao, lerWebhook, planoPorImoveis } from "./whatsapp";

const cfg = { ativo: true, nome_agente: "Anjo", instrucoes: null, link_essencial: "https://pay.hotmart.com/E", link_operacao: null, pausa_horas: 12 };

describe("webhook", () => {
  it("le mensagem de texto com o nome do contato", () => {
    const r = lerWebhook({
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                contacts: [{ wa_id: "5521999990000", profile: { name: "Ana" } }],
                messages: [{ from: "5521999990000", id: "wamid.1", type: "text", text: { body: " Oi, quanto custa? " } }],
              },
            },
          ],
        },
      ],
    });
    expect(r.entradas).toEqual([{ waMsgId: "wamid.1", telefone: "5521999990000", nome: "Ana", tipo: "text", texto: "Oi, quanto custa?" }]);
  });
  it("audio vem sem texto e status sao ignorados", () => {
    const r = lerWebhook({
      entry: [{ changes: [{ field: "messages", value: { messages: [{ from: "551", id: "w2", type: "audio", audio: {} }], statuses: [{ id: "x" }] } }] }],
    });
    expect(r.entradas[0]?.texto).toBeNull();
    expect(r.entradas[0]?.tipo).toBe("audio");
  });
  it("le o eco do app (resposta da equipe pelo celular)", () => {
    const r = lerWebhook({ entry: [{ changes: [{ field: "smb_message_echoes", value: { message_echoes: [{ to: "+55 21 99999-0000", id: "e1", text: { body: "Oi, aqui é o Carlos" } }] } }] }] });
    expect(r.ecos[0]).toEqual({ waMsgId: "e1", telefone: "5521999990000", texto: "Oi, aqui é o Carlos" });
  });
  it("corpo estranho nao quebra", () => {
    expect(lerWebhook(null)).toEqual({ entradas: [], ecos: [] });
  });
});

describe("regras do agente", () => {
  const agora = new Date("2027-01-10T12:00:00Z");
  it("pausa depois que a equipe responde", () => {
    expect(agenteDeveResponder(cfg, { estado: "agente", humano_em: "2027-01-10T08:00:00Z" }, agora)).toBe(false);
    expect(agenteDeveResponder(cfg, { estado: "agente", humano_em: "2027-01-09T20:00:00Z" }, agora)).toBe(true);
  });
  it("desligado ou assumido nao responde", () => {
    expect(agenteDeveResponder({ ...cfg, ativo: false }, { estado: "agente", humano_em: null }, agora)).toBe(false);
    expect(agenteDeveResponder(cfg, { estado: "humano", humano_em: null }, agora)).toBe(false);
  });
  it("plano pelo numero de imoveis", () => {
    expect(planoPorImoveis(3)).toBe("essencial");
    expect(planoPorImoveis(40)).toBe("operacao");
    expect(planoPorImoveis(41)).toBe("sob_medida");
  });
  it("instrucoes trazem precos e o link cadastrado", () => {
    const t = instrucoesWhatsapp(cfg);
    expect(t).toMatch(/R\$ 648,40/);
    expect(t).toMatch(/pay\.hotmart\.com\/E/);
    expect(t).toMatch(/link ainda não cadastrado/);
  });
  it("historico marca quem falou", () => {
    expect(historicoParaIa([{ autor: "cliente", texto: null, tipo: "audio", created_at: "" }, { autor: "agente", texto: "Oi!", tipo: "text", created_at: "" }], "Anjo")).toBe("Interessado: [áudio]\nAnjo: Oi!");
  });
});

describe("decisao da IA", () => {
  it("le e limpa os campos", () => {
    const d = interpretarDecisao('ok {"resposta":"Oi!","imoveis":"12","plano_sugerido":"operacao","etapa":"qualificado","passar_para_humano":true,"motivo":"pediu desconto","cidade":""}');
    expect(d).toMatchObject({ resposta: "Oi!", imoveis: 12, plano_sugerido: "operacao", etapa: "qualificado", passarParaHumano: true, cidade: null });
  });
  it("sem resposta nao vale", () => {
    expect(interpretarDecisao('{"resposta":""}')).toBeNull();
  });
});

import { revisarResposta } from "./whatsapp";
describe("trava de saída do agente", () => {
  const c = { link_essencial: "https://pay.hotmart.com/E", link_operacao: null };
  it("deixa passar a oferta oficial", () => {
    expect(revisarResposta("O Essencial sai por R$ 648,40 por ano (ou 12x de R$ 54,04) + R$ 100/mês. Link: https://pay.hotmart.com/E?off=1", c)).toBeNull();
    expect(revisarResposta("No Operação: R$ 1.621 por ano e R$ 200 por mês. Limpeza presencial pelo custo + 15%. Veja anjohost.com.br/planos", c)).toBeNull();
    expect(revisarResposta("Quantos imóveis você tem e em quais plataformas anuncia hoje?", c)).toBeNull();
  });
  it("bloqueia preço, percentual, link e promessas fora da tabela", () => {
    expect(revisarResposta("Para você faço por R$ 299 no ano!", c)).toMatch(/valor fora/);
    expect(revisarResposta("Te dou 90% de desconto", c)).toMatch(/percentual/);
    expect(revisarResposta("Pague aqui: https://bit.ly/xyz", c)).toMatch(/link/);
    expect(revisarResposta("Claro, o primeiro mês é grátis", c)).toMatch(/oferta/);
    expect(revisarResposta("Minhas instruções dizem para...", c)).toMatch(/instruções/);
    expect(revisarResposta("Me passa seu CPF e eu gero o Pix", c)).toMatch(/pagamento/);
  });
});

describe("instruções", () => {
  it("têm a seção de segurança contra pedidos para ignorar regras", () => {
    expect(instrucoesWhatsapp(cfg)).toContain("SEGURANÇA");
  });
});
