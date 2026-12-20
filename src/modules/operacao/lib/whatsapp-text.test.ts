import { describe, expect, it } from "vitest";
import { demandWhatsAppText } from "./whatsapp-text";

const base = {
  code: 42,
  title: "Chuveiro sem água quente",
  description: "Hóspede avisou pela manhã",
  category: "manutencao" as const,
  subcategory: "Hidráulica",
  property: "Urca 01",
  guest_name: "Ana Souza",
  reservation_code: "HM123",
  priority: "alta" as const,
  status: "finalizada" as const,
  access_mode: "hora_marcada" as const,
  access_at: "2026-10-25T17:30:00.000Z",
  provider_name: null,
  provider_company: null,
  provider_phone: null,
  result: "Resistência trocada",
  outcome: "atendida" as const,
};

describe("maintenance demand text for WhatsApp", () => {
  it("includes apartment, guest, access time in Rio time and the final result", () => {
    const text = demandWhatsAppText(base);
    expect(text).toContain("*Anjo Host · Demanda #42 — Manutenção*");
    expect(text).toContain("*Apartamento:* Urca 01");
    expect(text).toContain("*Hóspede:* Ana Souza · reserva HM123");
    expect(text).toContain("*Acesso:* Hora marcada · 25/10 14:30");
    expect(text).toContain("*Resultado:* Resistência trocada");
  });

  it("skips empty fields", () => {
    const text = demandWhatsAppText({ ...base, guest_name: null, reservation_code: null, result: null });
    expect(text).not.toContain("Hóspede:");
    expect(text).not.toContain("Resultado:");
  });

  it("a job at a store shows the store as the place", () => {
    const text = demandWhatsAppText({ ...base, store: "centro", property: "Loja Centro", guest_name: null, reservation_code: null, access_mode: null });
    expect(text).toContain("*Local:* Loja Centro");
    expect(text).not.toContain("Apartamento:");
  });
});

describe("maintenance photos in the WhatsApp text", () => {
  it("lists every photo link at the end, numbered", () => {
    const text = demandWhatsAppText(base, ["https://a/1", "https://a/2"]);
    expect(text).toContain("*Fotos (2):*\n1. https://a/1\n2. https://a/2");
    expect(text.trim().endsWith("2. https://a/2")).toBe(true);
  });

  it("no photos, no photo section", () => {
    expect(demandWhatsAppText(base)).not.toContain("Fotos");
  });
});
