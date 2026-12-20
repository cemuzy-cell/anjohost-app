import { describe, expect, it } from "vitest";
import { MESES, salvarValoresMensais, resumoPreco } from "./assinatura";

describe("valores de assinatura", () => {
  it("preserva valores distintos de janeiro a dezembro e meses sem valor", () => {
    expect(MESES).toHaveLength(12);
    expect(salvarValoresMensais(["1.200,50", "1500.75", "", "0", "2000", "2100", "2200", "2300", "2400", "2500", "2600", "3000"]))
      .toEqual([1200.5, 1500.75, null, 0, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 3000]);
  });
  it("usa o menor aluguel cadastrado sem acrescentar consumo elétrico desconhecido", () => {
    expect(resumoPreco("assinatura", [3000, 1500, null], 9999)).toBe("A partir de R$ 1.500,00/mês");
    expect(resumoPreco("venda", [1500], 9999)).toBe("R$ 9.999,00");
  });
  it("recusa valores negativos ou inválidos", () => {
    expect(() => salvarValoresMensais(["-1"])).toThrow();
    expect(() => salvarValoresMensais(["abc"])).toThrow();
  });
});