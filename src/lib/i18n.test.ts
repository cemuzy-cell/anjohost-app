import { describe, expect, it, beforeEach } from "vitest";
import { configurarLocal, dinheiro, locale, nomeCanal, simbolo, t } from "@/lib/i18n";
import { ES } from "@/lib/i18n-es";
import { EN } from "@/lib/i18n-en";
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
    expect(_traduzirTexto("Valor (R$)")).toBe("Monto (COL$)");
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

  it("cliente em Dubai: inglês, dirham e Despegar", () => {
    configurarLocal({ idioma: "en", moeda: "AED", fuso: "Asia/Dubai", pais: "AE" });
    expect(t("Reservas")).toBe("Reservations");
    expect(locale()).toBe("en-AE");
    expect(simbolo()).toBe("AED");
    expect(_traduzirTexto(" Salvar ")).toBe(" Save ");
    expect(_traduzirTexto("Valor (R$)")).toBe("Amount (AED)");
  });

  it("Portugal e Espanha em euro", () => {
    configurarLocal({ idioma: "pt", moeda: "EUR", fuso: "Europe/Lisbon", pais: "PT" });
    expect(locale()).toBe("pt-PT");
    expect(t("Reservas")).toBe("Reservas");
    expect(dinheiro(10)).toContain("€");
    configurarLocal({ idioma: "es", moeda: "EUR", fuso: "Europe/Madrid", pais: "ES" });
    expect(locale()).toBe("es-ES");
    expect(nomeCanal("Decolar")).toBe("Despegar");
  });

  it("dicionário inglês cobre as descrições dos módulos", () => {
    for (const m of MODULES) expect(EN[m.description], m.description).toBeTruthy();
  });

  it("instruções da IA em inglês e em português de Portugal", () => {
    const base = "Resumo em português do Brasil. Canal Decolar.";
    const en = paraIdioma(base, { idioma: "en", pais: "QA" });
    expect(en).toContain("em inglês");
    expect(en).toContain("Catar");
    const pt = paraIdioma(base, { idioma: "pt", pais: "PT" });
    expect(pt).toContain("em português de Portugal");
  });
});
