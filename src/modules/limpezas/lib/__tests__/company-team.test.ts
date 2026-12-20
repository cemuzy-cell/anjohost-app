import { expect, test } from "vitest";
import { accessProfile, canCreateRole, cleaningAssignmentGroups, cleaningInTab, linkedCleaners, profileRoles, redistributableCleanings, ANJOHOST_COMPANY_ID } from "../company-team";

const team = [
  { id: "a", roles: ["cleaner"], cleared: true, companyIds: ["one", "two"] },
  { id: "b", roles: ["cleaner"], cleared: true, companyIds: ["three"] },
  { id: "c", roles: ["cleaner"], cleared: false, companyIds: ["one"] },
];

test("Anjo Host oferece todas as faxineiras vinculadas mesmo sem liberação", () => {
  const staff = [{ id: "sem-liberacao", roles: ["cleaner"], cleared: false, companyIds: [ANJOHOST_COMPANY_ID] }];
  expect(linkedCleaners(staff, ANJOHOST_COMPANY_ID).map(p => p.id)).toEqual(["sem-liberacao"]);
  expect(linkedCleaners(staff, "outra")).toEqual([]);
});
test("faxinas repassadas são atribuídas e pendentes ficam sem responsável", () => {
  expect(cleaningInTab({ status: "agendada", cleaner_id: "pessoa" }, "repassadas")).toBe(true);
  expect(cleaningInTab({ status: "agendada", cleaner_id: "pessoa" }, "pendentes")).toBe(false);
  expect(cleaningInTab({ status: "agendada", cleaner_id: null }, "pendentes")).toBe(true);
  expect(cleaningInTab({ status: "concluida", cleaner_id: "pessoa" }, "repassadas")).toBe(false);
});
test("a faxineira pode atender várias empresas", () => {
  expect(linkedCleaners(team, "one").map(x => x.id)).toEqual(["a"]);
  expect(linkedCleaners(team, "two").map(x => x.id)).toEqual(["a"]);
});

test("supervisão de limpeza pode repassar para supervisores e faxineiras do mesmo cliente", () => {
  const staff = [...team,
    { id: "supervisor", roles: ["supervisor"], cleared: false, companyIds: ["one"] },
    { id: "outro-supervisor", roles: ["supervisor"], cleared: false, companyIds: ["two"] },
    { id: "supervisao-limpeza", roles: profileRoles("cleaning_supervisor"), cleared: true, companyIds: ["one"] },
  ];
  const groups = cleaningAssignmentGroups(staff, "one");
  expect(groups.supervisors.map(p => p.id)).toEqual(["supervisor", "supervisao-limpeza"]);
  expect(groups.cleaners.map(p => p.id)).toEqual(["a"]);
});

test("serviços já atribuídos podem ser repassados mas concluídos e cancelados não", () => {
  const rows = [
    { id: "assigned", cleaner_id: "person", status: "agendada" },
    { id: "started", cleaner_id: "person", status: "em_andamento" },
    { id: "done", cleaner_id: "person", status: "concluida" },
    { id: "cancelled", cleaner_id: "person", status: "cancelada" },
  ];
  expect(redistributableCleanings(rows).map(c => c.id)).toEqual(["assigned", "started"]);
});
test("não oferece faxineiras de outros clientes ou sem liberação", () => {
  expect(linkedCleaners(team, "three").map(x => x.id)).toEqual(["b"]);
  expect(linkedCleaners(team, null)).toEqual([]);
});
test("cliente cria operador mas operador não cria contas ou masters", () => {
  expect(canCreateRole(["client"], "operator")).toBe(true);
  expect(canCreateRole(["operator"], "cleaner")).toBe(false);
  expect(canCreateRole(["client"], "master")).toBe(false);
});

test("supervisão de limpeza executa e distribui sem ganhar supervisão geral ou master", () => {
  expect(profileRoles("cleaning_supervisor")).toEqual(["operator", "cleaner"]);
  expect(accessProfile(["cleaner", "operator"])).toBe("cleaning_supervisor");
});
test("supervisão e cliente podem cadastrar supervisão de limpeza, operador não", () => {
  expect(canCreateRole(["supervisor"], "cleaning_supervisor")).toBe(true);
  expect(canCreateRole(["client"], "cleaning_supervisor")).toBe(true);
  expect(canCreateRole(["operator", "cleaner"], "cleaning_supervisor")).toBe(false);
});
test("supervisão de limpeza recebe apenas faxinas dos clientes vinculados e precisa estar liberada", () => {
  const combined = [{ id: "mixed", roles: profileRoles("cleaning_supervisor"), cleared: true, companyIds: ["one"] }];
  expect(linkedCleaners(combined, "one").map(p => p.id)).toEqual(["mixed"]);
  expect(linkedCleaners(combined, "two")).toEqual([]);
  expect(linkedCleaners([{ id: "mixed", roles: profileRoles("cleaning_supervisor"), cleared: false, companyIds: ["one"] }], "one")).toEqual([]);
});

test("distribuição comum oferece supervisoras de limpeza e faxineiras vinculadas e liberadas", () => {
  const staff = [...team, { id: "supervisora", roles: profileRoles("cleaning_supervisor"), cleared: true, companyIds: ["one"] }];
  const groups = cleaningAssignmentGroups(staff, "one");
  expect(groups.supervisors.map(p => p.id)).toEqual(["supervisora"]);
  expect(groups.cleaners.map(p => p.id)).toEqual(["a"]);
});

test("Master vê todas as faxineiras e supervisoras sem vínculo ou liberação", () => {
  const staff = [...team,
    { id: "supervisora", roles: ["supervisor"], cleared: false, companyIds: [] },
    { id: "supervisora-limpeza", roles: profileRoles("cleaning_supervisor"), cleared: false, companyIds: [] },
    { id: "operador", roles: ["operator"], cleared: true, companyIds: [] },
  ];
  const groups = cleaningAssignmentGroups(staff, null, undefined, true);
  expect(groups.supervisors.map(p => p.id)).toEqual(["supervisora", "supervisora-limpeza"]);
  expect(groups.cleaners.map(p => p.id)).toEqual(["a", "b", "c"]);
});

test("distribuição não oferece supervisora sem liberação ou de outra empresa", () => {
  const staff = [
    { id: "bloqueada", roles: profileRoles("cleaning_supervisor"), cleared: false, companyIds: ["one"] },
    { id: "outra", roles: profileRoles("cleaning_supervisor"), cleared: true, companyIds: ["two"] },
    { id: "operador", roles: ["operator"], cleared: true, companyIds: ["one"] },
  ];
  expect(cleaningAssignmentGroups(staff, "one")).toEqual({ supervisors: [], cleaners: [] });
});