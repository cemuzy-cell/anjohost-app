// Team access levels and who may create / change / block whom. Shared by the Equipe page and the
// server functions that write roles, so the rule is defined once (covered by src/test/access-levels.test.ts).

export type Level = "master" | "supervisao" | "operador" | "demo";
type AppRole = "master" | "admin" | "atendente" | "demo";

export const LEVELS: ReadonlyArray<{ id: Level; label: string; hint: string }> = [
  { id: "demo", label: "Demo", hint: "Somente visualização. Não altera dados nem envia mensagens." },
  { id: "operador", label: "Operador", hint: "Atende as conversas." },
  { id: "supervisao", label: "Supervisão", hint: "Atende, vê a Supervisão, treina a IA e cadastra operadores." },
  { id: "master", label: "Master", hint: "Acesso total. Não pode ser bloqueado nem rebaixado." },
];

export function levelLabel(level: Level | null | undefined): string {
  return LEVELS.find((l) => l.id === level)?.label ?? "Operador";
}

export function levelOf(roles: ReadonlyArray<string>): Level {
  if (roles.includes("demo")) return "demo";
  if (roles.includes("master")) return "master";
  if (roles.includes("admin")) return "supervisao";
  return "operador";
}

export function rolesFor(level: Level): AppRole[] {
  if (level === "demo") return ["demo"];
  if (level === "master") return ["master", "admin", "atendente"];
  if (level === "supervisao") return ["admin", "atendente"];
  return ["atendente"];
}

/** Levels a person may give to a new account: Master any level, Supervisão only operators. */
export function creatableLevels(actor: Level | null | undefined): Level[] {
  if (actor === "master") return ["operador", "supervisao", "master", "demo"];
  if (actor === "supervisao") return ["operador"];
  return [];
}

export function canCreate(actor: Level | null | undefined, target: Level): boolean {
  return creatableLevels(actor).includes(target);
}

/** Only Master changes someone's level, and nobody demotes a Master. */
export function canChangeLevel(actor: Level | null | undefined, targetCurrent: Level, isSelf = false): boolean {
  return actor === "master" && !isSelf && targetCurrent !== "master";
}

/** Approve/block: Master everyone but other masters; Supervisão only operators. */
export function canBlock(actor: Level | null | undefined, target: Level, isSelf = false): boolean {
  if (isSelf || target === "master") return false;
  if (actor === "master") return true;
  return actor === "supervisao" && target === "operador";
}

/** Change someone's login e-mail / password: Master for Supervisão and Operadores; Supervisão only Operadores.
 * Nobody changes a Master's credentials (or their own) from the Equipe page. */
export function canEditCredentials(actor: Level | null | undefined, target: Level, isSelf = false): boolean {
  if (isSelf || target === "master") return false;
  if (actor === "master") return true;
  return actor === "supervisao" && target === "operador";
}

/** Missing identity fails closed; a Demo marker always overrides other roles. */
export function canMutate(level: Level | null | undefined): boolean {
  return level === "master" || level === "supervisao" || level === "operador";
}
