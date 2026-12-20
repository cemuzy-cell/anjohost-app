import { describe, it, expect } from "vitest";
import { authErrorMessage } from "@/modules/comissoes/lib/auth-errors";

describe("authErrorMessage", () => {
  it("asks for the current password when the service requires it", () => {
    expect(authErrorMessage({ code: "current_password_required", message: "Current password required when setting new password." }))
      .toBe("Informe sua senha atual para trocar a senha.");
  });
  it("explains weak passwords in Portuguese", () => {
    expect(authErrorMessage({ message: "Password is known to be weak and easy to guess, please choose a different one." }))
      .toMatch(/fraca/);
  });
});
