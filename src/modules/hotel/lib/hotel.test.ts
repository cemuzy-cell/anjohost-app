import { describe, expect, it } from "vitest";
import { cafeDoDia, governancaDoDia, noites, ocupacao, totalConta, unidadeLivre, unidades, type Hospedagem, type Leito, type Quarto } from "./hotel";

const q = (o: Partial<Quarto>): Quarto => ({ id: "q", nome: "101", tipo: "privativo", andar: null, capacidade: 2, diaria: 200, cafe_incluso: true, descricao: null, ativo: true, ordem: 0, ...o });
const h = (o: Partial<Hospedagem>): Hospedagem => ({
  id: "h", booking_id: null, quarto_id: "p1", leito_id: null, hospede: "Ana", documento: null, telefone: null, email: null,
  pessoas: 1, entrada: "2027-01-10", saida: "2027-01-13", canal: "balcao", status: "reservada", cafe_incluso: true, diaria: 100,
  observacoes: null, checkin_em: null, checkout_em: null, pago: false, forma_pagamento: null, ...o,
});
const quartos = [q({ id: "p1", nome: "101" }), q({ id: "d1", nome: "Dorm 6", tipo: "dormitorio", capacidade: 3, diaria: 70 })];
const leitos: Leito[] = [1, 2, 3].map((n) => ({ id: `l${n}`, quarto_id: "d1", nome: `Cama ${n}`, ordem: n, ativo: true }));

describe("hotel", () => {
  it("conta unidades: privativo vale 1, dormitorio vale 1 por leito", () => {
    expect(unidades(quartos, leitos)).toHaveLength(4);
  });

  it("calcula ocupacao da noite", () => {
    const hs = [h({ id: "a", quarto_id: "p1", pessoas: 2 }), h({ id: "b", quarto_id: "d1", leito_id: "l1" }), h({ id: "c", quarto_id: "d1", leito_id: "l2", status: "cancelada" })];
    const o = ocupacao(quartos, leitos, hs, "2027-01-11");
    expect(o).toMatchObject({ total: 4, ocupadas: 2, livres: 2, pct: 50, hospedes: 3 });
    expect(ocupacao(quartos, leitos, hs, "2027-01-13").ocupadas).toBe(0); // dia do check-out nao ocupa a noite
  });

  it("bloqueia leito ja ocupado e libera outro leito do mesmo dormitorio", () => {
    const hs = [h({ id: "b", quarto_id: "d1", leito_id: "l1" })];
    expect(unidadeLivre(hs, "d1", "l1", "2027-01-12", "2027-01-14")).toBe(false);
    expect(unidadeLivre(hs, "d1", "l2", "2027-01-12", "2027-01-14")).toBe(true);
    expect(unidadeLivre(hs, "d1", "l1", "2027-01-13", "2027-01-15")).toBe(true); // entra no dia da saida
  });

  it("lista o cafe da manha da manha seguinte ate a manha do check-out", () => {
    const hs = [h({ id: "a", pessoas: 2 }), h({ id: "b", quarto_id: "d1", leito_id: "l1", cafe_incluso: false })];
    expect(cafeDoDia(hs, "2027-01-10").lista).toHaveLength(0); // chegou hoje: cafe so amanha
    const c = cafeDoDia(hs, "2027-01-13");
    expect(c.pessoasInclusas).toBe(2);
    expect(c.pessoasSemCafe).toBe(1);
  });

  it("fecha a conta com diarias e consumo", () => {
    const t = totalConta(h({ diaria: 150 }), [{ quantidade: 2, valor_unit: 8.5 }, { quantidade: 1, valor_unit: 30 }]);
    expect(noites(h({}))).toBe(3);
    expect(t).toEqual({ diarias: 450, consumo: 47, total: 497 });
  });

  it("sugere governanca: saida, arrumacao e troca de enxoval", () => {
    const hs = [
      h({ id: "a", quarto_id: "p1", entrada: "2027-01-10", saida: "2027-01-12", status: "hospedado" }),
      h({ id: "b", quarto_id: "d1", leito_id: "l1", entrada: "2027-01-09", saida: "2027-01-15", status: "hospedado" }),
    ];
    const g = governancaDoDia(quartos, hs, "2027-01-12");
    expect(g.find((x) => x.quarto.id === "p1")?.tipo).toBe("saida");
    expect(g.find((x) => x.quarto.id === "d1")?.tipo).toBe("troca_enxoval"); // 3 noites desde a entrada
    expect(governancaDoDia(quartos, hs, "2027-01-11").find((x) => x.quarto.id === "d1")?.tipo).toBe("arrumacao");
  });
});
