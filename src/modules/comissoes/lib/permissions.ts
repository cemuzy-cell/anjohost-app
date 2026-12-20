import type { Role } from "@/modules/comissoes/lib/me";

/** Only the Master may set a new password for another team member. */
export function canChangeOthersPassword(actor: Role | null | undefined) {
  return actor === "master";
}
