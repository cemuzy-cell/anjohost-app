import { describe, expect, it } from "vitest";
import { comMargem, diariaPorHospedes, estadiaMinima, opcoesOcupacao, regraVale, validarEstadia, type RegraEstadia, type RegrasImovel } from "./regras-reserva";

const im: RegrasImovel = {
  id: "a",
  base_price: 300,
  min_stay: 2,
  max_guests: 4,
  hospedes_incluidos: 2,
  valor_hospede_extra: 50,
  max_noites: 28,
  sem_checkin: [0], // domingo
  sem_checkout: [],
};
const regra = (r: Partial<RegraEstadia>): RegraEstadia => ({ id: "r", nome: "x", imoveis: [], de: null, ate: null, dias_semana: [], min_noites: 3, ativo: true, ...r });

describe("estadia mínima", () => {
  it("usa o mínimo do imóvel sem regras", () => expect(estadiaMinima(im, "2027-01-06", [])).toBe(2));
  it("a maior regra que vale ganha", () => {
    const rs = [regra({ min_noites: 3 }), regra({ min_noites: 5, de: "2027-02-05", ate: "2027-02-10" })];
    expect(estadiaMinima(im, "2027-02-06", rs)).toBe(5);
    expect(estadiaMinima(im, "2027-02-20", rs)).toBe(3);
  });
  it("dia da semana e imóvel", () => {
    const sexta = regra({ dias_semana: [5], min_noites: 2 });
    expect(regraVale(sexta, "a", "2027-01-08")).toBe(true); // sexta
    expect(regraVale(sexta, "a", "2027-01-07")).toBe(false);
    expect(regraVale(regra({ imoveis: ["b"] }), "a", "2027-01-08")).toBe(false);
  });
  it("valor gravado na data tem prioridade", () => expect(estadiaMinima(im, "2027-01-06", [regra({ min_noites: 7 })], 4)).toBe(4));
});

describe("hóspedes e canais", () => {
  it("cobra o hóspede extra por noite", () => {
    expect(diariaPorHospedes(im, 300, 2)).toBe(300);
    expect(diariaPorHospedes(im, 300, 4)).toBe(400);
  });
  it("opções de ocupação para a Channex", () => {
    const o = opcoesOcupacao(im);
    expect(o.map((x) => x.occupancy)).toEqual([1, 2, 3, 4]);
    expect(o.find((x) => x.is_primary)?.occupancy).toBe(2);
    expect(o[3]?.derived_option?.rate[0]).toEqual(["increase_by_amount", "100.00"]);
  });
  it("margem do canal", () => expect(comMargem(300, 15)).toBe(345));
});

describe("validação de reserva direta", () => {
  it("barra check-in no domingo", () => expect(validarEstadia(im, "2027-01-10", "2027-01-13", 2, [])).toMatchObject({ ok: false }));
  it("barra estadia curta", () => expect(validarEstadia(im, "2027-01-06", "2027-01-07", 2, [])).toMatchObject({ ok: false }));
  it("barra acima da capacidade", () => expect(validarEstadia(im, "2027-01-06", "2027-01-09", 6, [])).toMatchObject({ ok: false }));
  it("aceita reserva dentro das regras", () => expect(validarEstadia(im, "2027-01-06", "2027-01-09", 3, [])).toEqual({ ok: true }));
});
