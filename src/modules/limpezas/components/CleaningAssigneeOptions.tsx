import { cleaningAssignmentGroups } from "@/modules/limpezas/lib/company-team";

type Staff = { id: string; full_name: string | null; roles: string[]; cleared: boolean; companyIds: string[] };

export function CleaningAssigneeOptions({ team, companyId, keepId, isMaster = false }: { team: Staff[]; companyId?: string | null | undefined; keepId?: string | null | undefined; isMaster?: boolean }) {
  const groups = cleaningAssignmentGroups(team, companyId, keepId, isMaster);
  return <>
    {groups.supervisors.length > 0 && <optgroup label="Supervisoras de limpeza">
      {groups.supervisors.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}
    </optgroup>}
    {groups.cleaners.length > 0 && <optgroup label="Faxineiras">
      {groups.cleaners.map(person => <option key={person.id} value={person.id}>{person.full_name}</option>)}
    </optgroup>}
  </>;
}