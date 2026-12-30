import { describe, expect, it } from "vitest";
import { contratoMarkdown, mdParaHtml, planoPorUnidades, precos, type Lead } from "./vendas";

const lead = (o: Partial<Lead>): Lead => ({
  id: "x", created_at: "", updated_at: "", nome: "Ana", empresa: null, documento: "123", email: "a@b.com", whatsapp: null, cidade: null,
  endereco: "Rua 1", imoveis: "Apto 1", unidades: 2, plano: null, canais: "Airbnb", manutencao: "padrao", adicionais: null, pagamento: "pix",
  vencimento: 5, inicio: "2027-01-05", origem: null, etapa: "proposta", proximo_passo: null, proximo_em: null, desconto_extra_pct: 0,
  anuidade_manual: null, manutencao_manual: null, notas: null, ...o,
});

describe("vendas", () => {
  it("plano e preços oficiais pelas unidades", () => {
    expect(planoPorUnidades(4)).toBe("essencial");
    expect(planoPorUnidades(5)).toBe("operacao");
    expect(planoPorUnidades(41)).toBe("sob_medida");
    expect(precos(lead({}))).toMatchObject({ plano: "essencial", cheia: 648.4, direta: 551.14, anuidade: 551.14, manutencao: 100, primeiroAno: 1751.14 });
    expect(precos(lead({ unidades: 8, desconto_extra_pct: 30 }))).toMatchObject({ plano: "operacao", direta: 1377.85, anuidade: 964.5, manutencao: 200 });
    expect(precos(lead({ unidades: 23, manutencao: "completa" })).manutencao).toBe(850);
  });
  it("contrato preenchido sem campos em aberto", () => {
    const md = contratoMarkdown(lead({}));
    expect(md).not.toContain("{{");
    expect(md).toContain("Plano Essencial");
    expect(md).toContain("R$ 551,14");
    expect(md).toContain("4.3-A");
    expect(md).toContain("24 horas por dia");
    expect(md).toContain("| Financeiro por imóvel e relatórios | Sim |");
    const html = mdParaHtml(md);
    expect(html).toContain("<table>");
    expect(html).not.toContain("\\[");
    expect(() => contratoMarkdown(lead({ unidades: 70 }))).toThrow();
  });
});
