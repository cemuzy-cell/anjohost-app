import { expect, test } from "vitest";
import { canManageAccounts } from "../user-permissions";

test("apenas Master altera nome, e-mail e senha de todas as contas", () => {
  expect(canManageAccounts(["master", "supervisor"])).toBe(true);
  for (const role of ["supervisor", "cleaner", "client", "maintenance", "operator"]) {
    expect(canManageAccounts([role])).toBe(false);
  }
});