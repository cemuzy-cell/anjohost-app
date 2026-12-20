import {
  Headset,
  Wrench,
  Wifi,
  UserRound,
  HardHat,
  Shapes,
  Sun,
  Moon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/modules/operacao/lib/utils";
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  SHIFTS,
  shiftHoursLabel,
  type DemandCategory,
  type DemandPriority,
  type DemandStatus,
  type ShiftKind,
} from "@/modules/operacao/lib/constants";

export const CATEGORY_ICON: Record<DemandCategory, LucideIcon> = {
  atendimento: Headset,
  manutencao: Wrench,
  utilidades: Wifi,
  proprietario: UserRound,
  mao_de_obra: HardHat,
  diversas: Shapes,
};

const statusTone: Record<DemandStatus, string> = {
  aberta: "text-status-open bg-status-open/12 border-status-open/30",
  em_andamento: "text-status-progress bg-status-progress/12 border-status-progress/30",
  pendente: "text-status-pending bg-status-pending/12 border-status-pending/30",
  finalizada: "text-status-done bg-status-done/12 border-status-done/30",
};

const priorityTone: Record<DemandPriority, string> = {
  baixa: "text-priority-low",
  media: "text-priority-medium",
  alta: "text-priority-high",
  urgente: "text-priority-urgent",
};

const pill =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

export function StatusBadge({ status }: { status: DemandStatus }) {
  return (
    <span className={cn(pill, statusTone[status])}>
      <span className="size-1.5 rounded-full bg-current" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: DemandPriority }) {
  return (
    <span className={cn(pill, "border-border bg-secondary", priorityTone[priority])}>
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function CategoryTag({
  category,
  subcategory,
}: {
  category: DemandCategory;
  subcategory?: string | null;
}) {
  const Icon = CATEGORY_ICON[category];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon className="size-3.5 text-primary" />
      {CATEGORY_LABEL[category]}
      {subcategory ? <span className="text-foreground/80">· {subcategory}</span> : null}
    </span>
  );
}

export function ShiftBadge({ shift, withHours }: { shift: ShiftKind; withHours?: boolean }) {
  const Icon = shift === "day" ? Sun : Moon;
  return (
    <span
      className={cn(
        pill,
        shift === "day"
          ? "text-day bg-day/10 border-day/30"
          : "text-night bg-night/10 border-night/30",
      )}
    >
      <Icon className="size-3.5" />
      {SHIFTS[shift].label}
      {withHours ? <span className="opacity-75">{shiftHoursLabel(shift)}</span> : null}
    </span>
  );
}
