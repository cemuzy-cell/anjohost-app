import { describe, expect, it } from "vitest";
import { BLOCOS_DO_PLANO } from "./access";
import { MODULES, modulosVisiveis } from "./modules";

const liberados = (plano: "basico" | "completo", tipo: "temporada" | "hotel" = "temporada") =>
  modulosVisiveis({ cliente_id: "c", cliente_nome: "C", master: false, papel: "admin", tipo, blocos: BLOCOS_DO_PLANO[plano]! }).map((m) => m.id);

describe("planos de acesso", () => {
  it("Básico tem todos os módulos menos CRM, RH, Financeiro e Comissões, e não tem IA", () => {
    expect(liberados("basico").sort()).toEqual(["atendimento", "inventario", "limpezas", "operacao", "proprietario", "reservas"]);
    expect(BLOCOS_DO_PLANO.basico).not.toContain("ia");
  });
  it("Completo libera tudo, inclusive a IA (menos o módulo do outro tipo de negócio)", () => {
    expect(liberados("completo")).toHaveLength(MODULES.length - 1);
    expect(liberados("completo")).not.toContain("hotel");
    expect(BLOCOS_DO_PLANO.completo).toContain("ia");
  });
  it("Cliente hotel vê o módulo Hotel e não vê o portal do proprietário", () => {
    const h = liberados("completo", "hotel");
    expect(h).toContain("hotel");
    expect(h).not.toContain("proprietario");
  });
});
