import { describe, expect, it } from "vitest";
import {
  apiPhone,
  checkinInputSchema,
  checkinRow,
  demandInputSchema,
  demandRow,
  readItems,
} from "@/modules/operacao/lib/public-api";

describe("public API", () => {
  it("accepts one item, a list, or { itens }", () => {
    expect(readItems({ titulo: "a" })).toHaveLength(1);
    expect(readItems([{}, {}])).toHaveLength(2);
    expect(readItems({ itens: [{}, {}, {}] })).toHaveLength(3);
    expect(readItems("x")).toBeNull();
  });

  it("requires a reason for a pending demand and a result for a finalized one", () => {
    const base = { titulo: "Chuveiro", categoria: "manutencao" };
    expect(demandInputSchema.safeParse({ ...base, status: "pendente" }).success).toBe(false);
    expect(demandInputSchema.safeParse({ ...base, status: "finalizada" }).success).toBe(false);
    expect(demandInputSchema.safeParse({ ...base, categoria: "outra" }).success).toBe(false);
  });

  it("a finalized demand is recorded as attended by its author", () => {
    const d = demandInputSchema.parse({
      titulo: "Wi-Fi",
      categoria: "utilidades",
      status: "finalizada",
      resultado: "Roteador reiniciado",
      registrado_em: "2026-10-01T10:00:00-03:00",
    });
    const row = demandRow(d, "user-1");
    expect(row.outcome).toBe("atendida");
    expect(row.finalized_by).toBe("user-1");
    expect(row.finalized_at).toBe("2026-10-01T10:00:00-03:00");
  });

  it("keeps external ids apart from Guesty ones", () => {
    const d = demandInputSchema.parse({ titulo: "x", categoria: "diversas", id_externo: "42" });
    expect(demandRow(d, "u").external_id).toBe("api:42");
  });

  it("re-sending a check-in only writes the fields that were sent", () => {
    const c = checkinInputSchema.parse({ hospede_nome: "Ana", checkin_em: "2026-11-01T15:00:00-03:00" });
    const row = checkinRow(c);
    expect(row).not.toHaveProperty("status");
    expect(row).not.toHaveProperty("notes");
    expect(row.source).toBe("api");
  });

  it("adds +55 to Brazilian phones sent without country code", () => {
    expect(apiPhone("21 98765-4321")).toBe("+5521987654321");
    expect(apiPhone("+1 415 555 0100")).toBe("+14155550100");
  });
});
