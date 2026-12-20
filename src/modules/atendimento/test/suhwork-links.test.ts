import { APP_URL } from "@/lib/app-url";
import { describe, expect, it } from "vitest";
import { canRegisterCheckin, checkinLink, demandLink } from "@/modules/atendimento/lib/suhwork-links";

const conv = { channel: "airbnb", contact_name: "Vicente", contact_phone: null, listing_name: "Copa 98" };
const params = (url: string) => new URL(url).searchParams;

describe("links to Suhworkdaynight", () => {
  it("guest demand opens the new-demand form with guest and apartment filled", () => {
    const url = demandLink(conv);
    expect(url.startsWith(`${APP_URL}/operacao/demandas/nova?`)).toBe(true);
    expect(params(url).get("categoria")).toBe("atendimento");
    expect(params(url).get("hospede")).toBe("Vicente");
    expect(params(url).get("imovel")).toBe("Copa 98");
  });
  it("owner chat demand is category proprietario and does not fill the guest", () => {
    const url = demandLink({ ...conv, channel: "whatsapp_proprietario", contact_name: "Dona Ana" });
    expect(params(url).get("categoria")).toBe("proprietario");
    expect(params(url).get("hospede")).toBeNull();
  });
  it("check-in button only in guest conversations", () => {
    expect(canRegisterCheckin("booking")).toBe(true);
    expect(canRegisterCheckin("whatsapp_hospede")).toBe(true);
    expect(canRegisterCheckin("whatsapp_proprietario")).toBe(false);
    expect(checkinLink()).toBe(`${APP_URL}/operacao/checkins`);
  });
  it("apartment names that are only numbers are sent as text so the other app opens", () => {
    const url = demandLink({ ...conv, listing_name: "98" });
    expect(params(url).get("imovel")).toBe('"98"');
    expect(params(demandLink(conv)).get("imovel")).toBe("Copa 98");
  });
});

import { checkinPayload, checkinViaApi, demandPayload, rioDate, rioIso } from "@/modules/atendimento/lib/suhwork-links";

describe("Operação API payloads", () => {
  const demand = {
    titulo: "  Chuveiro frio ",
    categoria: "manutencao" as const,
    prioridade: "alta" as const,
    descricao: "",
    imovel: "98",
    hospede_nome: "Vicente",
    hospede_telefone: "",
    codigo_reserva: "HM123",
  };
  it("demand is registered open, in the attendant's name, once per click", () => {
    const body = demandPayload(demand, "Carlos@SuhCasaCopacabana.com", "abc");
    expect(body).toMatchObject({
      id_externo: "talk:abc",
      titulo: "Chuveiro frio",
      categoria: "manutencao",
      prioridade: "alta",
      status: "aberta",
      imovel: "98",
      codigo_reserva: "HM123",
      registrado_por_email: "carlos@suhcasacopacabana.com",
    });
    expect(body).not.toHaveProperty("descricao");
  });
  it("check-in goes through the API only for WhatsApp guests (Guesty already syncs the rest)", () => {
    expect(checkinViaApi("whatsapp_hospede")).toBe(true);
    expect(checkinViaApi("airbnb")).toBe(false);
    expect(checkinViaApi("booking")).toBe(false);
    expect(checkinViaApi("guesty_outros")).toBe(false);
  });
  it("check-in uses Rio time, 15:00 when no arrival time, one record per conversation", () => {
    const base = {
      hospede_nome: "Ana",
      imovel: "",
      data: "2026-11-02",
      horario: "",
      checkout: "2026-11-05",
      hospedes: "3",
      hospede_telefone: "",
      observacoes: "",
      status: "previsto" as const,
    };
    expect(checkinPayload(base, "c1")).toMatchObject({
      id_externo: "talk:c1",
      checkin_em: "2026-11-02T15:00:00-03:00",
      checkout_em: "2026-11-05T11:00:00-03:00",
      hospedes: 3,
    });
    expect(checkinPayload({ ...base, horario: "18:30" }, "c1")).toMatchObject({
      checkin_em: "2026-11-02T18:30:00-03:00",
      horario_chegada: "18:30",
    });
    expect(rioIso("2026-11-02")).toBe("2026-11-02T15:00:00-03:00");
  });
  it("late-night UTC times still count as the Rio day", () => {
    expect(rioDate("2026-11-03T01:30:00Z")).toBe("2026-11-02");
  });
});

import { docsPayload } from "@/modules/atendimento/lib/suhwork-links";

describe("documents received", () => {
  it("Guesty reservations are found by confirmation code, in the attendant's name", () => {
    expect(docsPayload({ id: "c1", channel: "airbnb", reservation_code: "HM42" }, "Ana@X.com")).toEqual({
      recebido: true,
      registrado_por_email: "ana@x.com",
      codigo_confirmacao: "HM42",
    });
  });
  it("WhatsApp guests use the check-in registered from this conversation", () => {
    expect(docsPayload({ id: "c9", channel: "whatsapp_hospede", reservation_code: null }, null)).toEqual({
      recebido: true,
      id_externo: "talk:c9",
    });
  });
  it("Guesty chat without code falls back to guest name + Rio check-in day", () => {
    expect(
      docsPayload(
        { id: "c1", channel: "airbnb", reservation_code: null, contact_name: "Vicente", check_in: "2026-12-11T18:00:00Z" },
        null,
      ),
    ).toEqual({ recebido: true, hospede_nome: "Vicente", data_checkin: "2026-12-11" });
  });
  it("no reservation code or owner chat: nothing to mark", () => {
    expect(docsPayload({ id: "c1", channel: "booking", reservation_code: null }, null)).toBeNull();
    expect(docsPayload({ id: "c1", channel: "whatsapp_proprietario", reservation_code: "X" }, null)).toBeNull();
  });
});
