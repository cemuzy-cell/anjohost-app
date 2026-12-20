import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CheckinStatus, DemandCategory, DemandOutcome } from "@/modules/operacao/lib/constants";

export type ReportPeriod = "dia" | "semana" | "mes";

export const REPORT_PERIOD_LABEL: Record<ReportPeriod, string> = {
  dia: "Dia",
  semana: "Semana",
  mes: "Mês",
};

/** Weeks run Monday to Sunday. `to` is exclusive. */
export function periodRange(kind: ReportPeriod, anchor: Date) {
  let from: Date;
  let last: Date;
  if (kind === "dia") {
    from = startOfDay(anchor);
    last = from;
  } else if (kind === "semana") {
    from = startOfWeek(anchor, { weekStartsOn: 1 });
    last = startOfDay(endOfWeek(anchor, { weekStartsOn: 1 }));
  } else {
    from = startOfMonth(anchor);
    last = startOfDay(endOfMonth(anchor));
  }
  const to = addDays(last, 1);
  const days = eachDayOfInterval({ start: from, end: last });
  const label =
    kind === "dia"
      ? format(from, "EEEE, dd/MM/yyyy", { locale: ptBR })
      : kind === "semana"
        ? `${format(from, "dd/MM")} a ${format(last, "dd/MM/yyyy")}`
        : format(from, "MMMM 'de' yyyy", { locale: ptBR });
  return { from, to, days, label };
}

export function movePeriod(kind: ReportPeriod, anchor: Date, step: number) {
  if (kind === "dia") return addDays(anchor, step);
  if (kind === "semana") return addWeeks(anchor, step);
  return addMonths(anchor, step);
}

/** A check-in still to be done (not completed, not canceled). */
export function isCheckinOpen(status: CheckinStatus) {
  return status !== "realizado" && status !== "cancelado";
}

type CheckinLike = {
  checkin_at: string;
  status: CheckinStatus;
  in_person: boolean;
  docs_sent: boolean;
  code_received: boolean;
  assigned_to: string | null;
};

const dayKey = (iso: string | Date) => format(new Date(iso), "yyyy-MM-dd");

export function summarizeCheckins(list: CheckinLike[], days: Date[]) {
  const active = list.filter((c) => c.status !== "cancelado");
  const perDay = days.map((d) => {
    const k = dayKey(d);
    const of = active.filter((c) => dayKey(c.checkin_at) === k);
    return { day: d, total: of.length, done: of.filter((c) => c.status === "realizado").length };
  });
  const byAssignee = new Map<string, { total: number; done: number }>();
  for (const c of active) {
    if (!c.in_person || !c.assigned_to) continue;
    const row = byAssignee.get(c.assigned_to) ?? { total: 0, done: 0 };
    row.total += 1;
    if (c.status === "realizado") row.done += 1;
    byAssignee.set(c.assigned_to, row);
  }
  return {
    total: active.length,
    done: active.filter((c) => c.status === "realizado").length,
    open: active.filter((c) => c.status === "previsto" || c.status === "atrasado").length,
    problem: active.filter((c) => c.status === "problema").length,
    canceled: list.length - active.length,
    inPerson: active.filter((c) => c.in_person).length,
    docs: active.filter((c) => c.docs_sent).length,
    codeReceived: active.filter((c) => c.code_received).length,
    perDay,
    byAssignee: [...byAssignee.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.total - a.total),
  };
}

type DemandLike = {
  id: string;
  created_at: string;
  finalized_at: string | null;
  finalized_by: string | null;
  status: string;
  category: DemandCategory;
  outcome: DemandOutcome | null;
};

/**
 * `created`: demands registered in the period. `finalized`: demands finalized in the period
 * (may have been registered earlier).
 */
export function summarizeDemands(created: DemandLike[], finalized: DemandLike[], days: Date[]) {
  const byCategory = new Map<DemandCategory, { created: number; finalized: number }>();
  const bump = (c: DemandCategory, field: "created" | "finalized") => {
    const row = byCategory.get(c) ?? { created: 0, finalized: 0 };
    row[field] += 1;
    byCategory.set(c, row);
  };
  created.forEach((d) => bump(d.category, "created"));
  finalized.forEach((d) => bump(d.category, "finalized"));

  const byOutcome = new Map<DemandOutcome, number>();
  const byFinisher = new Map<string, number>();
  for (const d of finalized) {
    if (d.outcome) byOutcome.set(d.outcome, (byOutcome.get(d.outcome) ?? 0) + 1);
    if (d.finalized_by) byFinisher.set(d.finalized_by, (byFinisher.get(d.finalized_by) ?? 0) + 1);
  }

  return {
    created: created.length,
    finalized: finalized.length,
    stillOpen: created.filter((d) => d.status === "aberta" || d.status === "em_andamento").length,
    pending: created.filter((d) => d.status === "pendente").length,
    perDay: days.map((day) => {
      const k = dayKey(day);
      return {
        day,
        created: created.filter((d) => dayKey(d.created_at) === k).length,
        finalized: finalized.filter((d) => d.finalized_at && dayKey(d.finalized_at) === k).length,
      };
    }),
    byCategory,
    byOutcome,
    byFinisher: [...byFinisher.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count),
  };
}
