import { describe, expect, it } from "vitest";
import { suggestCommission } from "@/modules/comissoes/lib/me";

describe("suggestCommission", () => {
  it("passeios via CAP: 3% da venda", () => expect(suggestCommission("percentual", 3, 1000)).toBe(30));
  it("reserva direta: 0,5% da reserva", () => expect(suggestCommission("percentual", 0.5, 2000)).toBe(10));
  it("late/early: operador informa o valor", () => expect(suggestCommission("manual", 0, 500)).toBeNull());
  it("hive: valor x quantidade", () => expect(suggestCommission("por_unidade", 100, 0, 3)).toBe(300));
  it("captação: valor fixo R$ 50", () => expect(suggestCommission("fixo", 50, 999)).toBe(50));
});
