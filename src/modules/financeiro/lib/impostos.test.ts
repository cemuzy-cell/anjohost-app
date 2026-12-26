import { describe, expect, it } from "vitest";
import { aliquotaSimples, alertasReforma, irMensal, simularGestora, simularProprietario, type EntradaProprietario } from "./impostos";

const base: EntradaProprietario = { aluguel: 0, taxaAdm: 0, condominio: 0, iptu: 0, outrasDespesas: 0, outrosRendimentos: 0, deducoesLegais: 0, contabilidadePJ: 500 };

describe("IRPF 2026", () => {
  it("exemplo da Receita: R$ 6.000 paga R$ 394,54", () => {
    const r = irMensal(6000);
    expect(r.base).toBe(5392.8);
    expect(r.tabela).toBe(574.29);
    expect(r.reducao).toBe(179.75);
    expect(r.imposto).toBe(394.54);
  });
  it("até R$ 5 mil fica isento; acima de R$ 7.350 sem redução", () => {
    expect(irMensal(5000).imposto).toBe(0);
    expect(irMensal(4000).imposto).toBe(0);
    const r = irMensal(10000);
    expect(r.reducao).toBe(0);
    expect(r.imposto).toBe(r2(9392.8 * 0.275 - 908.73));
  });
  it("deduções legais maiores que o desconto simplificado são usadas", () => {
    expect(irMensal(10000, 1000).base).toBe(9000);
  });
});

const r2 = (n: number) => Math.round(n * 100) / 100;

describe("proprietário", () => {
  it("PF deduz taxa de adm, condomínio e IPTU; outras despesas não", () => {
    const [pf] = simularProprietario({ ...base, aluguel: 12000, taxaAdm: 2000, condominio: 800, iptu: 200, outrasDespesas: 500 });
    expect(pf!.imposto).toBe(irMensal(9000).imposto);
    expect(pf!.liquido).toBe(r2(12000 - 3500 - pf!.imposto));
  });
  it("PF com outra renda calcula o imposto adicional", () => {
    const [pf] = simularProprietario({ ...base, aluguel: 3000, outrosRendimentos: 8000 });
    expect(pf!.imposto).toBe(r2(irMensal(11000).imposto - irMensal(8000).imposto));
  });
  it("PJ no presumido: 32% de base, PIS e COFINS sobre a receita", () => {
    const [, pj] = simularProprietario({ ...base, aluguel: 20000 });
    // base 6.400: IRPJ 960, CSLL 576, PIS 130, COFINS 600
    expect(pj!.tributos.map((t) => t.valor)).toEqual([960, 576, 130, 600]);
    expect(pj!.imposto).toBe(2266);
    expect(pj!.aliquotaEfetiva).toBe(11.33);
  });
  it("PJ: adicional de IRPJ e dividendos acima de R$ 50 mil", () => {
    const [, pj] = simularProprietario({ ...base, aluguel: 200000, contabilidadePJ: 0 });
    const irpj = pj!.tributos.find((t) => t.nome === "IRPJ")!.valor;
    expect(irpj).toBe(r2(0.15 * 64000 + 0.1 * 44000));
    expect(pj!.tributos.some((t) => t.nome === "IRRF dividendos")).toBe(true);
  });
});

describe("gestora", () => {
  it("alíquota efetiva do Simples", () => {
    expect(aliquotaSimples("III", 120000)).toBe(0.06);
    expect(aliquotaSimples("III", 300000)).toBeCloseTo((300000 * 0.112 - 9360) / 300000, 10);
    expect(aliquotaSimples("V", 5_000_000)).toBeNull();
  });
  it("fator R decide o anexo", () => {
    const [comFolha] = simularGestora({ receita: 30000, folha: 9000, despesas: 0, issPct: 5 });
    expect(comFolha!.titulo).toContain("Anexo III");
    const [semFolha] = simularGestora({ receita: 30000, folha: 2000, despesas: 0, issPct: 5 });
    expect(semFolha!.titulo).toContain("Anexo V");
  });
  it("acima de R$ 4,8 mi só sobra o presumido", () => {
    const c = simularGestora({ receita: 500000, folha: 0, despesas: 0, issPct: 5 });
    expect(c).toHaveLength(1);
    expect(c[0]!.id).toBe("presumido");
  });
});

describe("reforma", () => {
  it("alerta de contribuinte PF de IBS/CBS", () => {
    expect(alertasReforma("proprietario", 25000, 4).some((t) => t.startsWith("Atenção"))).toBe(true);
    expect(alertasReforma("proprietario", 25000, 2).some((t) => t.startsWith("Atenção"))).toBe(false);
  });
});

import { mediasDoPeriodo } from "./impostos";
describe("médias do período", () => {
  it("separa condomínio e IPTU das outras despesas e tira a média", () => {
    const im = { id: "a", name: "A", proprietario: "Ana", taxa_limpeza: 100, custo_limpeza: 60, taxa_adm_pct: 20 };
    const rs = [{ id: "r", listing_id: "a", channel: "direto", check_in: "2027-01-10", check_out: "2027-01-14", total: 900, status: "confirmada" }];
    const lc = [
      { id: "1", listing_id: "a", data: "2027-01-05", tipo: "despesa" as const, categoria: "Condomínio", descricao: null, valor: 600, quem_paga: "proprietario" as const },
      { id: "2", listing_id: "a", data: "2027-02-05", tipo: "despesa" as const, categoria: "Energia elétrica", descricao: null, valor: 200, quem_paga: "proprietario" as const },
    ];
    const m = mediasDoPeriodo(["2027-01", "2027-02"], [im], rs, lc, {});
    expect(m.aluguel).toBe(400); // 800 / 2
    expect(m.taxaAdm).toBe(80);
    expect(m.condominio).toBe(300);
    expect(m.outrasDespesas).toBe(100);
    expect(m.receitaGestora).toBe(130); // (160 + 100) / 2
    expect(m.despesasGestora).toBe(30);
  });
});
