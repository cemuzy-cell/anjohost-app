import { Link } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Home, User } from "lucide-react";
import type { Demand, TeamMember } from "@/modules/operacao/lib/data";
import { nameOf } from "@/modules/operacao/lib/data";
import { CategoryTag, PriorityBadge, ShiftBadge, StatusBadge } from "@/modules/operacao/components/badges";

export function DemandCard({ demand, team }: { demand: Demand; team?: TeamMember[] }) {
  return (
    <Link
      to="/operacao/demandas/$id"
      params={{ id: demand.id }}
      className="group block rounded-xl border bg-card p-4 shadow-card transition-colors hover:border-primary/40 hover:bg-surface-raised"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono">#{demand.code}</span>
            <span>·</span>
            <span>
              {formatDistanceToNow(new Date(demand.created_at), { addSuffix: true, locale: ptBR })}
            </span>
          </div>
          <h3 className="mt-1 truncate font-semibold group-hover:text-primary">{demand.title}</h3>
        </div>
        <StatusBadge status={demand.status} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <CategoryTag category={demand.category} subcategory={demand.subcategory} />
        {demand.property ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Home className="size-3.5" /> {demand.property}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <User className="size-3.5" /> {demand.assigned_to ? nameOf(team, demand.assigned_to) : "Sem responsável"}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <PriorityBadge priority={demand.priority} />
        <ShiftBadge shift={demand.shift} />
      </div>
      {demand.status === "pendente" && demand.pending_reason ? (
        <p className="mt-3 rounded-lg bg-status-pending/10 px-3 py-2 text-xs text-status-pending">
          Pendente: {demand.pending_reason}
        </p>
      ) : null}
    </Link>
  );
}
