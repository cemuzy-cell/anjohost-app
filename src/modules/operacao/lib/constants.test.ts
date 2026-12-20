import { APP_URL } from "@/lib/app-url";
import { describe, expect, it } from "vitest";
import { hasPhotos, photoLink } from "./constants";
import {
  TEAM_LABEL,
  TEAM_ORDER,
  currentShift,
  isFrontline,
  isManager,
  isValidWorkHours,
  shiftHoursLabel,
  workHoursLabel,
  workPeriodLabel,
  needsDailyShift,
  outcomeTargetCategory,
  hasProviderFields,
  isValidPhone,
  hasAccessFields,
  needsAccessTime,
  isStayingNow,
  forwardOnRegister,
  finalizeOutcomes,
  hasWhatsAppCopy,
  hasStoreOption,
  STORE_LABEL,
} from "./constants";
import { rioInputToIso, isoToRioInput } from "./checkin-rules";

const at = (h: number, m = 0) => new Date(2026, 9, 23, h, m);

describe("shifts", () => {
  it("12x36 is gone: the working day runs 08h–22h", () => {
    expect(shiftHoursLabel("day")).toBe("08h–22h");
    expect(workHoursLabel(null, null)).toBe("Turno do dia");
  });

  it("there is no night shift: any hour belongs to the working day", () => {
    expect(currentShift(at(10))).toBe("day");
    expect(currentShift(at(23))).toBe("day");
    expect(currentShift(at(3))).toBe("day");
  });

  it("daily shift options: manhã 08–15, tarde 15–22, híbrido 08–22", () => {
    expect(workPeriodLabel("manha")).toBe("Manhã · 08h–15h");
    expect(workPeriodLabel("tarde")).toBe("Tarde · 15h–22h");
    expect(workPeriodLabel("hibrido")).toBe("Híbrido · 08h–22h");
  });

  it("only operadores and estagiários choose their shift at login", () => {
    expect(needsDailyShift("operador")).toBe(true);
    expect(needsDailyShift("estagiario")).toBe(true);
    expect(needsDailyShift("supervisor")).toBe(false);
    expect(needsDailyShift("master")).toBe(false);
  });

  it("intermediate hours must be between 08h and 22h", () => {
    expect(isValidWorkHours(8, 14)).toBe(true);
    expect(isValidWorkHours(16, 22)).toBe(true);
    expect(isValidWorkHours(7, 14)).toBe(false);
    expect(isValidWorkHours(10, 23)).toBe(false);
    expect(isValidWorkHours(14, 14)).toBe(false);
    expect(workHoursLabel(8, 14)).toBe("Intermediário · 08h–14h");
  });
});

describe("roles", () => {
  it("master and supervisor are managers, operador and estagiário are not", () => {
    expect(isManager("master")).toBe(true);
    expect(isManager("supervisor")).toBe(true);
    expect(isManager("operador")).toBe(false);
    expect(isManager("estagiario")).toBe(false);
    expect(isManager(null)).toBe(false);
  });

  it("estagiário works like an operador", () => {
    expect(isFrontline("estagiario")).toBe(true);
    expect(isFrontline("operador")).toBe(true);
    expect(isFrontline("supervisor")).toBe(false);
  });
});

describe("teams", () => {
  it("operators are split into Centro and Copacabana", () => {
    expect(TEAM_ORDER).toEqual(["centro", "copacabana"]);
    expect(TEAM_LABEL.centro).toBe("Centro");
    expect(TEAM_LABEL.copacabana).toBe("Copacabana");
  });
});

describe("finalizing demands", () => {
  it("forwarding to maintenance opens a Manutenção demand", () => {
    expect(outcomeTargetCategory("repassada_manutencao")).toBe("manutencao");
  });
  it("forwarding to specialized service opens a Mão de obra demand", () => {
    expect(outcomeTargetCategory("repassada_especializado")).toBe("mao_de_obra");
  });
  it("an attended demand opens no new demand", () => {
    expect(outcomeTargetCategory("atendida")).toBeNull();
  });
  it("only specialized-service demands ask for provider name, company and mobile", () => {
    expect(hasProviderFields("mao_de_obra")).toBe(true);
    expect(hasProviderFields("manutencao")).toBe(false);
  });
  it("provider mobile accepts Brazilian numbers", () => {
    expect(isValidPhone("(21) 99999-1234")).toBe(true);
    expect(isValidPhone("")).toBe(true);
    expect(isValidPhone("1234")).toBe(false);
  });
  it("atendimento can be transferred to manutenção or manutenção especializada when registered", () => {
    expect(forwardOnRegister("atendimento")).toEqual(["repassada_manutencao", "repassada_especializado"]);
  });
  it("manutenção can only be transferred to manutenção especializada", () => {
    expect(forwardOnRegister("manutencao")).toEqual(["repassada_especializado"]);
    expect(finalizeOutcomes("manutencao")).toEqual(["atendida", "repassada_especializado"]);
  });
  it("manutenção especializada is not forwarded any further", () => {
    expect(finalizeOutcomes("mao_de_obra")).toEqual(["atendida"]);
    expect(forwardOnRegister("mao_de_obra")).toEqual([]);
  });
  it("proprietário can be transferred to manutenção or especializada when registered, like atendimento", () => {
    expect(forwardOnRegister("proprietario")).toEqual(["repassada_manutencao", "repassada_especializado"]);
  });
  it("proprietário, manutenção and especializada can be copied to WhatsApp", () => {
    expect(hasWhatsAppCopy("proprietario")).toBe(true);
    expect(hasWhatsAppCopy("manutencao")).toBe(true);
    expect(hasWhatsAppCopy("mao_de_obra")).toBe(true);
    expect(hasWhatsAppCopy("atendimento")).toBe(false);
  });
});

describe("stores", () => {
  it("maintenance and specialized jobs can be at Loja Centro or Loja Copacabana", () => {
    expect(hasStoreOption("manutencao")).toBe(true);
    expect(hasStoreOption("mao_de_obra")).toBe(true);
    expect(hasStoreOption("atendimento")).toBe(false);
    expect(hasStoreOption("proprietario")).toBe(false);
    expect(STORE_LABEL.centro).toBe("Loja Centro");
    expect(STORE_LABEL.copacabana).toBe("Loja Copacabana");
  });
});

describe("apartment access on demands", () => {
  it("maintenance and specialized-service demands ask how to enter the apartment", () => {
    expect(hasAccessFields("manutencao")).toBe(true);
    expect(hasAccessFields("mao_de_obra")).toBe(true);
    expect(hasAccessFields("atendimento")).toBe(false);
    expect(hasAccessFields("utilidades")).toBe(false);
  });
  it("only 'hora marcada' needs a date and time", () => {
    expect(needsAccessTime("hora_marcada")).toBe(true);
    expect(needsAccessTime("entrada_autorizada")).toBe(false);
    expect(needsAccessTime("com_hospede")).toBe(false);
    expect(needsAccessTime("sem_hospede")).toBe(false);
  });
  it("a guest is staying between check-in and check-out", () => {
    const now = new Date("2026-10-24T17:00:00Z");
    expect(isStayingNow("2026-10-20T18:00:00Z", "2026-10-26T14:00:00Z", now)).toBe(true);
    expect(isStayingNow("2026-10-25T18:00:00Z", "2026-10-28T14:00:00Z", now)).toBe(false);
    expect(isStayingNow("2026-10-20T18:00:00Z", "2026-10-24T14:00:00Z", now)).toBe(false);
  });
  it("scheduled time is typed in Rio time", () => {
    expect(rioInputToIso("2026-10-25T14:30")).toBe("2026-10-25T17:30:00.000Z");
    expect(isoToRioInput("2026-10-25T17:30:00.000Z")).toBe("2026-10-25T14:30");
    expect(rioInputToIso("")).toBeNull();
  });
});

import { presenceOf } from "./constants";

describe("presenceOf (usuários ativos)", () => {
  const now = new Date("2026-10-24T18:00:00-03:00").getTime();
  it("is online when seen within the last 3 minutes", () => {
    expect(presenceOf(new Date(now - 2 * 60_000).toISOString(), now)).toBe("online");
  });
  it("is recent (not online) after 3 minutes and up to 24h", () => {
    expect(presenceOf(new Date(now - 4 * 60_000).toISOString(), now)).toBe("recente");
    expect(presenceOf(new Date(now - 23 * 3600_000).toISOString(), now)).toBe("recente");
  });
  it("is away after 24h and 'nunca' without any access", () => {
    expect(presenceOf(new Date(now - 25 * 3600_000).toISOString(), now)).toBe("ausente");
    expect(presenceOf(null, now)).toBe("nunca");
  });
});


describe("demand photos", () => {
  it("atendimento, maintenance and specialized jobs take photos; others don't", () => {
    expect(hasPhotos("atendimento")).toBe(true);
    expect(hasPhotos("manutencao")).toBe(true);
    expect(hasPhotos("mao_de_obra")).toBe(true);
    expect(hasPhotos("proprietario")).toBe(false);
  });

  it("photo links point to the published app", () => {
    expect(photoLink("abc")).toBe(`${APP_URL}/api/operacao/public/foto/abc`);
  });
});

import { assignableRoles, canManageRole } from "./constants";

describe("quem gerencia acessos", () => {
  it("Master creates and changes any role, including other Masters", () => {
    expect(assignableRoles("master")).toEqual(["master", "supervisor", "operador", "estagiario"]);
    expect(canManageRole("master", "master")).toBe(true);
    expect(canManageRole("master", "supervisor")).toBe(true);
  });
  it("Supervisors only manage operators and interns", () => {
    expect(assignableRoles("supervisor")).toEqual(["operador", "estagiario"]);
    expect(canManageRole("supervisor", "operador")).toBe(true);
    expect(canManageRole("supervisor", "estagiario")).toBe(true);
    expect(canManageRole("supervisor", "supervisor")).toBe(false);
    expect(canManageRole("supervisor", "master")).toBe(false);
  });
  it("operators and interns manage no one", () => {
    expect(assignableRoles("operador")).toEqual([]);
    expect(canManageRole("operador", "operador")).toBe(false);
    expect(canManageRole("estagiario", "estagiario")).toBe(false);
  });
});
