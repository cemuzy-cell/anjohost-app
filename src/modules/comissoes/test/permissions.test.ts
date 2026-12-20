import { describe, expect, it } from "vitest";
import { canChangeOthersPassword } from "@/modules/comissoes/lib/permissions";

describe("alterar senha de outros", () => {
  it("master pode", () => expect(canChangeOthersPassword("master")).toBe(true));
  it("supervisor não pode", () => expect(canChangeOthersPassword("supervisor")).toBe(false));
  it("operador não pode", () => expect(canChangeOthersPassword("operador")).toBe(false));
  it("closer não pode", () => expect(canChangeOthersPassword("closer")).toBe(false));
});
