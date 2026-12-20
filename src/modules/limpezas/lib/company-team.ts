export function linkedCleaners<T extends { id: string; roles: string[]; cleared: boolean; companyIds: string[] }>(team: T[], companyId: string | null | undefined, keepId?: string | null) {
  return team.filter((person) =>
    (person.roles.includes("cleaner") || person.roles.includes("supervisor")) &&
    (companyId === ANJOHOST_COMPANY_ID || !person.roles.includes("cleaner") || person.cleared || person.id === keepId) &&
    !!companyId && person.companyIds.includes(companyId));
}

export const ANJOHOST_COMPANY_ID = "c25c5475-eb2c-40ba-aba8-816d7861e41b";

export function cleaningInTab(cleaning: { status: string; cleaner_id: string | null }, tab: string) {
  if (tab === "repassadas") return !!cleaning.cleaner_id && ["agendada", "em_andamento"].includes(cleaning.status);
  if (tab === "pendentes") return !cleaning.cleaner_id && cleaning.status === "agendada";
  return cleaning.status === tab;
}

export function redistributableCleanings<T extends { status: string }>(cleanings: T[]) {
  return cleanings.filter(cleaning => !["cancelada", "concluida"].includes(cleaning.status));
}

export function cleaningAssignmentGroups<T extends { id: string; roles: string[]; cleared: boolean; companyIds: string[] }>(team: T[], companyId: string | null | undefined, keepId?: string | null, isMaster = false) {
  const eligible = isMaster
    ? team.filter(person => person.roles.includes("cleaner") || person.roles.includes("supervisor"))
    : linkedCleaners(team, companyId, keepId);
  return {
    supervisors: eligible.filter(person => person.roles.includes("operator") || person.roles.includes("supervisor")),
    cleaners: eligible.filter(person => !person.roles.includes("operator") && !person.roles.includes("supervisor")),
  };
}

export function canCreateRole(roles: string[], role: string) {
  return roles.includes("master") || (roles.includes("supervisor") && ["cleaner", "cleaning_supervisor"].includes(role)) || (roles.includes("client") && ["supervisor", "cleaner", "operator", "cleaning_supervisor"].includes(role));
}

export type AccessProfile = "master" | "supervisor" | "cleaner" | "client" | "maintenance" | "operator" | "cleaning_supervisor";

export function profileRoles(profile: AccessProfile): Exclude<AccessProfile, "cleaning_supervisor">[] {
  if (profile === "cleaning_supervisor") return ["operator", "cleaner"];
  if (profile === "master") return ["master", "supervisor"];
  return [profile];
}

export function accessProfile(roles: string[]): AccessProfile | "" {
  if (roles.includes("master")) return "master";
  if (roles.includes("supervisor")) return "supervisor";
  if (roles.includes("operator") && roles.includes("cleaner")) return "cleaning_supervisor";
  return (["operator", "cleaner", "client", "maintenance"] as const).find(role => roles.includes(role)) ?? "";
}