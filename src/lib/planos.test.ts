import { describe, expect, it } from "vitest";
import { BLOCOS_DO_PLANO } from "./access";
import { MODULES } from "./modules";

const liberados = (plano: "basico" | "completo") => MODULES.filter((m) => BLOCOS_DO_PLANO[plano]!.includes(m.bloco)).map((m) => m.id);

describe("planos de acesso", () => {
  it("Básico tem todos os módulos menos CRM, RH, Financeiro e Comissões, e não tem IA", () => {
    expect(liberados("basico").sort()).toEqual(["atendimento", "inventario", "limpezas", "operacao", "proprietario", "reservas"]);
    expect(BLOCOS_DO_PLANO.basico).not.toContain("ia");
  });
  it("Completo libera tudo, inclusive a IA", () => {
    expect(liberados("completo")).toHaveLength(MODULES.length);
    expect(BLOCOS_DO_PLANO.completo).toContain("ia");
  });
});
