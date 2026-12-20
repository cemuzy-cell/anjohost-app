import { describe, expect, it } from "vitest";
import { fmtTime, notifyRecipients, parseTimes, slotStartISO } from "./appointments";

describe("agenda de atendimento", () => {
  it("horário digitado pelo master é horário de Brasília", () => {
    expect(slotStartISO("2026-11-10", "09:00")).toBe("2026-11-10T12:00:00.000Z");
    expect(fmtTime(slotStartISO("2026-11-10", "09:00"))).toBe("09:00");
  });

  it("aceita vários horários de uma vez", () => {
    expect(parseTimes("14:00, 9:00 10h30; 9:00 25:00")).toEqual(["09:00", "10:30", "14:00"]);
  });

  it("avisos por e-mail vão para quem atende", () => {
    expect(notifyRecipients("carlos")).toEqual(["cemuzy@gmail.com"]);
    expect(notifyRecipients("suellen")).toEqual(["cemuzy@gmail.com"]);
    expect(notifyRecipients("alana")).toEqual(["cemuzy@gmail.com"]);
    expect(notifyRecipients("copacabana")).toEqual([
      "cemuzy@gmail.com", "cemuzy@gmail.com", "cemuzy@gmail.com",
    ]);
  });
});
