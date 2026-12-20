import { describe, expect, it } from "vitest";
import { calcular, limitesDoMes, type Imovel, type Reserva } from "./calc";

const im: Imovel = { id: "a", name: "Copa 101", proprietario: null, taxa_limpeza: 100, custo_limpeza: 60, taxa_adm_pct: 20 };
const res = (o: Partial<Reserva>): Reserva => ({ id: "r", listing_id: "a", channel: "airbnb", check_in: "2027-01-10", check_out: "2027-01-14", total: 900, status: "confirmada", ...o });

describe("financeiro", () => {
  it("limites do mes", () => {
    expect(limitesDoMes("2027-02")).toEqual({ inicio: "2027-02-01", fim: "2027-03-01", dias: 28 });
    expect(limitesDoMes("2027-12-15")).toEqual({ inicio: "2027-12-01", fim: "2028-01-01", dias: 31 });
  });

  it("reserva inteira no mes: diarias, limpeza, comissao, taxa e repasse", () => {
    const { total } = calcular("2027-01", [im], [res({})], [], { airbnb: 10 });
    expect(total.noites).toBe(4);
    expect(total.diarias).toBe(800);
    expect(total.limpezaCobrada).toBe(100);
    expect(total.comissaoCanal).toBe(90); // 10% de 900
    expect(total.taxaAdm).toBe(144); // 20% de (800 - 80)
    expect(total.repasse).toBe(576); // 800 - 80 - 144
    expect(total.resultadoGestora).toBe(174); // 144 + 100 - 10 - 60
  });

  it("reserva que atravessa o mes rateia as diarias e poe a limpeza no mes da entrada", () => {
    const r = res({ check_in: "2027-01-30", check_out: "2027-02-03", total: 500 }); // 4 noites, 2 em jan
    const jan = calcular("2027-01", [im], [r], [], {}).total;
    const fev = calcular("2027-02", [im], [r], [], {}).total;
    expect(jan.diarias).toBe(200);
    expect(fev.diarias).toBe(200);
    expect(jan.limpezaCobrada).toBe(100);
    expect(fev.limpezaCobrada).toBe(0);
    expect(fev.custoLimpeza).toBe(0);
  });

  it("cancelada nao entra; despesas e receitas manuais por quem paga", () => {
    const { total } = calcular("2027-01", [im], [res({ status: "cancelada" })], [
      { id: "1", listing_id: "a", data: "2027-01-05", tipo: "despesa", categoria: "Condomínio", descricao: null, valor: 300, quem_paga: "proprietario" },
      { id: "2", listing_id: null, data: "2027-01-06", tipo: "despesa", categoria: "Software", descricao: null, valor: 50, quem_paga: "gestora" },
      { id: "3", listing_id: "a", data: "2027-02-01", tipo: "despesa", categoria: "IPTU", descricao: null, valor: 999, quem_paga: "proprietario" },
    ], {});
    expect(total.diarias).toBe(0);
    expect(total.despesasProp).toBe(300);
    expect(total.despesasGestora).toBe(50);
    expect(total.repasse).toBe(-300);
    expect(total.resultadoGestora).toBe(-50);
  });
});
