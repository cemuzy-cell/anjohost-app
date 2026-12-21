import { describe, expect, it, beforeEach } from "vitest";
import { configurarLocal, dinheiro, locale, nomeCanal, simbolo, t } from "@/lib/i18n";
import { ES } from "@/lib/i18n-es";
import { _traduzirTexto } from "@/lib/i18n-dom";
import { paraIdioma } from "@/modules/reservas/lib/ia-idioma";
import { MODULES } from "@/lib/modules";

describe("idioma do cliente", () => {
  beforeEach(() => configurarLocal(null));

  it("português é o padrão e não traduz nada", () => {
    expect(t("Reservas do mês")).toBe("Reservas do mês");
    expect(locale()).toBe("pt-BR");
    expect(nomeCanal("Decolar")).toBe("Decolar");
    expect(dinheiro(1234.5)).toContain("R$");
  });

  it("cliente do México: espanhol, peso mexicano e Despegar", () => {
    configurarLocal({ idioma: "es", moeda: "MXN", fuso: "America/Mexico_City", pais: "MX" });
    expect(t("Reservas do mês")).toBe("Reservas del mes");
    expect(t("Texto sem tradução")).toBe("Texto sem tradução");
    expect(locale()).toBe("es-MX");
    expect(nomeCanal("Airbnb, Booking e Decolar")).toBe("Airbnb, Booking e Despegar");
    expect(simbolo()).toBe("MX$");
    expect(dinheiro(1500)).toMatch(/1,500\.00/);
  });

  it("tradutor da tela mantém espaços e troca R$ e Decolar", () => {
    configurarLocal({ idioma: "es", moeda: "COP", fuso: "America/Bogota", pais: "CO" });
    expect(_traduzirTexto("  Salvar ")).toBe("  Guardar ");
    expect(_traduzirTexto("Valor (R$)")).toBe("Valor (COL$)");
    expect(_traduzirTexto("Decolar")).toBe("Despegar");
    expect(_traduzirTexto("Nome próprio qualquer")).toBeNull();
  });

  it("todas as descrições dos módulos têm tradução", () => {
    for (const m of MODULES) {
      expect(ES[m.description], m.description).toBeTruthy();
    }
  });

  it("instruções da IA mudam para espanhol só para cliente em espanhol", () => {
    const base = "Resumo em português do Brasil. Canal Decolar.";
    expect(paraIdioma(base, { idioma: "pt", pais: "BR" })).toBe(base);
    const es = paraIdioma(base, { idioma: "es", pais: "MX" });
    expect(es).toContain("em espanhol latino-americano");
    expect(es).toContain("Despegar");
    expect(es).toContain("México");
  });
});
