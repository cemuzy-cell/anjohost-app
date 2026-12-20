import { describe, expect, it } from "vitest";
import { planoRegras } from "./contratos";

describe("planos de temporada", () => {
  it("15%: repasse 85%, cláusula de imóvel novo", () => expect(planoRegras("15")).toMatchObject({ comissao: 15, repasse: 85, beneficios: false, imovelNovo: true }));
  it("20%: sem benefícios", () => expect(planoRegras("20")).toMatchObject({ comissao: 20, repasse: 80, beneficios: false }));
  it("25%: com benefícios", () => expect(planoRegras("25")).toMatchObject({ comissao: 25, repasse: 75, beneficios: true }));
  it("20% com benefícios do 25%", () => expect(planoRegras("20b")).toMatchObject({ comissao: 20, repasse: 80, beneficios: true }));
});
