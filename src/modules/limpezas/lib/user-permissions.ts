export function canManageAccounts(roles: string[]) {
  return roles.includes("master");
}