import { describe, expect, it } from "vitest";
import { cafeDoDia, montarVinculos, planejarImportacao, resumoFinanceiro, noitesNoPeriodo, type Consumo, type ReservaCanal, governancaDoDia, noites, ocupacao, totalConta, unidadeLivre, unidades, type Hospedagem, type Leito, type Quarto } from "./hotel";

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

  it("importa reservas dos canais: cria, atualiza, cancela e conta as sem vinculo", () => {
    const r = (o: Partial<ReservaCanal>): ReservaCanal => ({ id: "b1", listing_id: "L1", guest_name: "Ana", guests: 2, phone: null, channel: "booking", check_in: "2027-01-10", check_out: "2027-01-12", total: 300, status: "confirmada", notes: null, ...o });
    const vinc = new Map([["L1", { quarto_id: "p1", leito_id: null }], ["L2", { quarto_id: "d1", leito_id: "l1" }]]);
    const existentes = [h({ id: "x", booking_id: "b2", entrada: "2027-01-10", saida: "2027-01-12" }), h({ id: "y", booking_id: "b3" })];
    const p = planejarImportacao([
      r({}), r({ id: "b2", check_out: "2027-01-14", guests: 1 }), r({ id: "b3", status: "cancelada" }), r({ id: "b4", listing_id: "SEM" }), r({ id: "b5", listing_id: "L2", channel: "direto", total: null }),
    ], vinc, existentes, quartos, "2027-01-01");
    expect(p.criar).toHaveLength(2);
    expect(p.criar[0]).toMatchObject({ booking_id: "b1", quarto_id: "p1", diaria: 150, pessoas: 2, status: "reservada", canal: "booking" });
    expect(p.criar[1]).toMatchObject({ leito_id: "l1", pessoas: 1, diaria: 70, canal: "site" });
    expect(p.atualizar).toEqual([{ id: "x", mudancas: { saida: "2027-01-14" } }, { id: "y", mudancas: { status: "cancelada" } }]);
    expect(p.semVinculo).toBe(1);
  });

  it("anuncio de cama escolhe cama livre e anuncio pai ocupa o dormitorio inteiro", () => {
    const r = (o: Partial<ReservaCanal>): ReservaCanal => ({ id: "b1", listing_id: "CAMA", guest_name: "Ana", guests: 1, phone: null, channel: "booking", check_in: "2027-01-10", check_out: "2027-01-12", total: 100, status: "confirmada", notes: null, ...o });
    const qs = [q({ id: "d1", nome: "Dorm", tipo: "dormitorio", capacidade: 3, diaria: 70, listing_id: "CAMA" })];
    const vinc = montarVinculos(qs, leitos, [{ id: "CAMA", pai_id: "PAI" }, { id: "PAI", pai_id: null }]);
    expect(vinc.get("CAMA")?.modo).toBe("uma_cama");
    expect(vinc.get("PAI")?.alvos).toHaveLength(3);
    const ocupada = [h({ id: "o", quarto_id: "d1", leito_id: "l1", entrada: "2027-01-09", saida: "2027-01-11" })];
    const p = planejarImportacao([r({}), r({ id: "b2" })], vinc, [], qs, "2027-01-01", ocupada);
    expect(p.criar.map((x) => x.leito_id)).toEqual(["l2", "l3"]);
    const p2 = planejarImportacao([r({}), r({ id: "b2" }), r({ id: "b3" })], vinc, [], qs, "2027-01-01", ocupada);
    expect(p2.semVaga).toHaveLength(1);
    const p3 = planejarImportacao([r({ id: "x", listing_id: "PAI", guests: 3, total: 300 })], vinc, [], qs, "2027-01-01");
    expect(p3.criar.map((x) => x.leito_id)).toEqual(["l1", "l2", "l3"]);
    expect(p3.criar.map((x) => x.diaria)).toEqual([150, 0, 0]);
  });

  it("resume o financeiro do periodo por noite", () => {
    expect(noitesNoPeriodo({ entrada: "2026-12-30", saida: "2027-01-03" }, "2027-01-01", "2027-01-31")).toBe(2);
    const hs = [
      h({ id: "a", quarto_id: "p1", entrada: "2027-01-01", saida: "2027-01-03", diaria: 200, status: "finalizada", pago: true, forma_pagamento: "Pix", canal: "booking" }),
      h({ id: "b", quarto_id: "d1", leito_id: "l1", entrada: "2027-01-02", saida: "2027-01-04", diaria: 70, status: "hospedado", canal: "hostelworld" }),
      h({ id: "c", quarto_id: "d1", leito_id: "l2", status: "cancelada", entrada: "2027-01-01", saida: "2027-01-05" }),
    ];
    const cs: Consumo[] = [{ id: "c1", hospedagem_id: "a", item_id: null, descricao: "Cerveja", categoria: "bar", quantidade: 2, valor_unit: 15, lancado_por: null, created_at: "2027-01-02T20:00:00Z" }];
    const r = resumoFinanceiro(quartos, leitos, hs, cs, "2027-01-01", "2027-01-03");
    expect(r).toMatchObject({ dias: 3, unidades: 4, disponiveis: 12, vendidas: 4, diarias: 540, consumo: 30, total: 570, adr: 135, revpar: 45, recebido: 430, aReceber: 140 });
    expect(r.ocupacao).toBeCloseTo(33.3);
    expect(r.porCanal[0]).toEqual({ canal: "booking", noites: 2, receita: 400 });
    expect(r.porDia.map((d) => d.ocupadas)).toEqual([1, 2, 1]);
  });
});
