import { describe, expect, it } from "vitest";
import { demoConversations, demoThread } from "@/modules/atendimento/lib/demo-inbox";

describe("Fictional Demo inbox", () => {
  it("fills each channel with fictional open and resolved conversations", () => {
    for (const channel of ["airbnb", "booking", "guesty_outros", "whatsapp_hospede", "whatsapp_proprietario"]) {
      const rows = demoConversations.filter((c) => c.channel === channel);
      expect(rows.filter((c) => c.status === "aberta")).toHaveLength(2);
      expect(rows.filter((c) => c.status === "resolvida")).toHaveLength(1);
      for (const row of rows) {
        expect(row.source).toBe("demo");
        expect(row.contact_phone).toBeNull();
        expect(row.contact_email).toBeNull();
        expect(demoThread(row.id).messages).toHaveLength(3);
      }
    }
  });
  it("a real conversation id never returns a Demo thread", () => {
    expect(demoThread("20000000-0000-4000-8000-000000000001")).toEqual({ messages: [], events: [] });
  });
});