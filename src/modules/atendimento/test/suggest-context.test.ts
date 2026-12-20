import { describe, expect, it } from "vitest";
import { accessAllowed, bestMatch, memoFacts, trainingsFor, trainingsPrompt, type Training } from "@/modules/atendimento/lib/suggest-context";

type Apt = { id: string; apelido: string; nome: string };
const apts: Apt[] = [
  { id: "a", apelido: "Copa 101", nome: "Studio Copacabana" },
  { id: "b", apelido: "Ipanema 202", nome: "Loft Ipanema" },
];
const names = (a: Apt) => [a.apelido, a.nome];

describe("apartment matching", () => {
  it("matches the Guesty listing nickname to the same apartment, ignoring case and accents", () => {
    expect(bestMatch("COPA 101", apts, names)?.id).toBe("a");
  });
  it("matches when the listing name contains the nickname", () => {
    expect(bestMatch("Ipanema 202 - vista mar", apts, names)?.id).toBe("b");
  });
  it("falls back to an apartment mentioned in the messages", () => {
    expect(bestMatch(null, apts, names, "Oi, sou dono do Loft Ipanema")?.id).toBe("b");
  });
  it("returns nothing when no apartment matches", () => {
    expect(bestMatch("Leblon 9", apts, names, "bom dia")).toBeNull();
  });
});

describe("apartment facts sent to the AI", () => {
  const row = {
    apelido: "Copa 101",
    wifi: "Rede Suh / senha 1234",
    senha_master: "999999",
    senha_usuario: "123456",
    senha_padrao: "000000",
    texto_liberado: "Sua senha da porta é 123456",
    proprietario: "João",
    proprietario_telefone: "21999999999",
    grupo_whatsapp: "https://chat.whatsapp.com/x",
  };
  it("never includes door passwords, the access text, owner phone or WhatsApp group", () => {
    const text = memoFacts(row, true).join("\n");
    expect(text).not.toContain("999999");
    expect(text).not.toContain("123456");
    expect(text).not.toContain("000000");
    expect(text).not.toContain("21999999999");
    expect(text).not.toContain("chat.whatsapp.com");
  });
  it("hides the owner's name in guest conversations", () => {
    expect(memoFacts(row, false).join("\n")).not.toContain("João");
    expect(memoFacts(row, true).join("\n")).toContain("João");
  });
  it("keeps the Wi-Fi details guests usually ask for", () => {
    expect(memoFacts(row, false)).toContain("Wi-Fi: Rede Suh / senha 1234");
  });
  it("on check-in day, includes the lock password and access text for guests", () => {
    const text = memoFacts(row, false, true).join("\n");
    expect(text).toContain("Senha da fechadura: 123456");
    expect(text).toContain("Sua senha da porta é 123456");
  });
  it("never includes the master password or password pattern, even on check-in day", () => {
    const text = memoFacts(row, false, true).join("\n");
    expect(text).not.toContain("999999");
    expect(text).not.toContain("000000");
  });
  it("never includes access info in owner conversations", () => {
    expect(memoFacts(row, true, true).join("\n")).not.toContain("123456");
  });
});

describe("when access info may be suggested", () => {
  // 30/10/2026 10:00 in São Paulo (UTC-3)
  const now = new Date("2026-10-30T13:00:00Z");
  it("allows it on the check-in day", () => {
    expect(accessAllowed("airbnb", "2026-10-30", now)).toBe(true);
  });
  it("blocks it the day before check-in", () => {
    expect(accessAllowed("booking", "2026-10-31", now)).toBe(false);
  });
  it("blocks it after the check-in day", () => {
    expect(accessAllowed("airbnb", "2026-10-29", now)).toBe(false);
  });
  it("uses São Paulo date: 23:30 on 29/10 in SP is still the 29th", () => {
    expect(accessAllowed("airbnb", "2026-10-30", new Date("2026-10-30T02:30:00Z"))).toBe(false);
  });
  it("blocks it without a check-in date", () => {
    expect(accessAllowed("whatsapp_hospede", null, now)).toBe(false);
  });
  it("blocks it in owner conversations", () => {
    expect(accessAllowed("whatsapp_proprietario", "2026-10-30", now)).toBe(false);
  });
});

describe("AI trainings", () => {
  const base = { guidance: "Responder assim", example_reply: null, active: true };
  const list: Training[] = [
    { ...base, id: "all", situation: "Pedido de desconto", audience: "todos" },
    { ...base, id: "guest", situation: "Early check-in", audience: "hospede" },
    { ...base, id: "owner", situation: "Repasse do mês", audience: "proprietario" },
    { ...base, id: "off", situation: "Pausado", audience: "todos", active: false },
  ];
  const ids = (ch: string) => trainingsFor(ch, list).map((t) => t.id);
  it("guest tabs get guest and 'all' trainings, never owner ones", () => {
    expect(ids("airbnb")).toEqual(["all", "guest"]);
    expect(ids("booking")).toEqual(["all", "guest"]);
    expect(ids("whatsapp_hospede")).toEqual(["all", "guest"]);
  });
  it("owner tab gets owner and 'all' trainings, never guest ones", () => {
    expect(ids("whatsapp_proprietario")).toEqual(["all", "owner"]);
  });
  it("paused trainings never reach the AI", () => {
    expect(ids("airbnb")).not.toContain("off");
  });
  it("numbers trainings T1, T2… with situation, guidance and example", () => {
    const text = trainingsPrompt([
      { ...base, id: "a", situation: "Early check-in", audience: "todos", example_reply: "Olá! Vamos verificar." },
      { ...base, id: "b", situation: "Barulho", audience: "todos" },
    ]);
    expect(text).toContain("T1. SITUAÇÃO: Early check-in");
    expect(text).toContain("EXEMPLO DE RESPOSTA: Olá! Vamos verificar.");
    expect(text).toContain("T2. SITUAÇÃO: Barulho");
  });
});
