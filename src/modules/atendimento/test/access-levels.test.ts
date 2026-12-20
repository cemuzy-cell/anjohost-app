import { describe, expect, it } from "vitest";
import { canBlock, canChangeLevel, canCreate, canEditCredentials, canMutate, levelOf, rolesFor } from "@/modules/atendimento/lib/access-levels";

describe("who may create accounts", () => {
  it("only Master creates Demo accounts", () => {
    expect(canCreate("master", "demo")).toBe(true);
    expect(canCreate("supervisao", "demo")).toBe(false);
    expect(canCreate("operador", "demo")).toBe(false);
    expect(canCreate("demo", "demo")).toBe(false);
  });
  it("Master can create Master, Supervisão and Operador", () => {
    expect(canCreate("master", "master")).toBe(true);
    expect(canCreate("master", "supervisao")).toBe(true);
    expect(canCreate("master", "operador")).toBe(true);
  });
  it("Supervisão can create operators only", () => {
    expect(canCreate("supervisao", "operador")).toBe(true);
    expect(canCreate("supervisao", "supervisao")).toBe(false);
    expect(canCreate("supervisao", "master")).toBe(false);
  });
  it("Operador cannot create accounts", () => {
    expect(canCreate("operador", "operador")).toBe(false);
  });
});

describe("Demo read-only access", () => {
  it("Demo cannot mutate, even with a leftover privileged role", () => {
    expect(rolesFor("demo")).toEqual(["demo"]);
    expect(levelOf(["demo", "admin", "atendente"])).toBe("demo");
    expect(canMutate(levelOf(["demo", "master"]))).toBe(false);
    expect(canMutate("demo")).toBe(false);
    expect(canMutate(undefined)).toBe(false);
    expect(canMutate("operador")).toBe(true);
  });
  it("Demo cannot manage accounts", () => {
    expect(canBlock("demo", "operador")).toBe(false);
    expect(canChangeLevel("demo", "operador")).toBe(false);
    expect(canEditCredentials("demo", "operador")).toBe(false);
  });
});

describe("changing levels", () => {
  it("only Master changes levels", () => {
    expect(canChangeLevel("master", "operador")).toBe(true);
    expect(canChangeLevel("supervisao", "operador")).toBe(false);
  });
  it("nobody demotes a Master", () => {
    expect(canChangeLevel("master", "master")).toBe(false);
  });
});

describe("blocking", () => {
  it("Supervisão blocks operators but not other supervisors", () => {
    expect(canBlock("supervisao", "operador")).toBe(true);
    expect(canBlock("supervisao", "supervisao")).toBe(false);
  });
  it("a Master account can never be blocked", () => {
    expect(canBlock("master", "master")).toBe(false);
  });
});

describe("levels and stored roles", () => {
  it("a Master keeps the supervision role so every supervision check applies", () => {
    expect(rolesFor("master")).toContain("admin");
    expect(levelOf(rolesFor("master"))).toBe("master");
    expect(levelOf(["admin", "atendente"])).toBe("supervisao");
    expect(levelOf(["atendente"])).toBe("operador");
  });
});

describe("changing e-mail and password of others", () => {
  it("Master changes e-mail/password of Supervisão and Operadores", () => {
    expect(canEditCredentials("master", "supervisao")).toBe(true);
    expect(canEditCredentials("master", "operador")).toBe(true);
  });
  it("Supervisão changes only Operadores", () => {
    expect(canEditCredentials("supervisao", "operador")).toBe(true);
    expect(canEditCredentials("supervisao", "supervisao")).toBe(false);
    expect(canEditCredentials("supervisao", "master")).toBe(false);
  });
  it("Operador changes nobody's access", () => {
    expect(canEditCredentials("operador", "operador")).toBe(false);
  });
  it("nobody changes a Master's access", () => {
    expect(canEditCredentials("master", "master")).toBe(false);
  });
});
