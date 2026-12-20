import { describe, expect, it } from "vitest";
import { codeStep, isSameDayBooking, isValidArrivalTime } from "./checkin-rules";

describe("same-day booking alert", () => {
  it("alerts when the reservation is made on the check-in day", () => {
    // 10h and 15h in Rio on 24/10
    expect(isSameDayBooking("2026-10-24T13:00:00Z", "2026-10-24T18:00:00Z")).toBe(true);
  });

  it("does not alert for a booking made the night before (Rio time)", () => {
    // 23h on 23/10 in Rio, check-in 15h on 24/10
    expect(isSameDayBooking("2026-10-24T02:00:00Z", "2026-10-24T18:00:00Z")).toBe(false);
  });

  it("does not alert without a booking date", () => {
    expect(isSameDayBooking(null, "2026-10-24T18:00:00Z")).toBe(false);
  });
});

describe("guest arrival time", () => {
  it("accepts HH:MM in 24h", () => {
    expect(isValidArrivalTime("14:30")).toBe(true);
    expect(isValidArrivalTime("24:00")).toBe(false);
    expect(isValidArrivalTime("9:00")).toBe(false);
  });
});

describe("door code after documents", () => {
  it("waits for the guest's documents before the code can be sent", () => {
    expect(codeStep({ docs_sent: false, code_sent: false, code_received: false })).toBe("aguardando_documentos");
  });
  it("lets the code be sent once documents arrived", () => {
    expect(codeStep({ docs_sent: true, code_sent: false, code_received: false })).toBe("enviar");
  });
  it("waits for the guest to confirm after the code is sent", () => {
    expect(codeStep({ docs_sent: true, code_sent: true, code_received: false })).toBe("aguardando_recebimento");
  });
  it("is done when the guest received the code", () => {
    expect(codeStep({ docs_sent: true, code_sent: true, code_received: true })).toBe("recebida");
  });
});
