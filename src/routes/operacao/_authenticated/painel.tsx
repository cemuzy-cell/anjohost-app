import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { startOfDay, endOfDay, format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CheckCheck,
  Clock,
  Repeat2,
  Users,
} from "lucide-react";
import { isCheckinOpen } from "@/modules/operacao/lib/reports";
import {
  checkinsQuery,
  demandsQuery,
  handoversQuery,
  meQuery,
  nameOf,
  teamQuery,
} from "@/modules/operacao/lib/data";
import {
  CATEGORY_HINT,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  CHECKIN_STATUS_LABEL,
  ROLE_LABEL,
  WORK_PERIOD_ORDER,
  isFrontline,
  isManager,
  shiftHoursLabel,
  workPeriodLabel,
} from "@/modules/operacao/lib/constants";
import { PageHeader, useCurrentShift } from "@/modules/operacao/components/app-shell";
import { CATEGORY_ICON, ShiftBadge } from "@/modules/operacao/components/badges";
import { useTodayShifts } from "@/modules/operacao/components/daily-shift";
import { DemandCard } from "@/modules/operacao/components/demand-card";
import { Button } from "@/modules/operacao/components/ui/button";
import { Empty } from "@/modules/operacao/components/empty";

export const Route = createFileRoute("/operacao/_authenticated/painel")({
  head: () => ({ meta: [{ title: "Painel · Operação Dia e Noite" }] }),
  component: Painel,
});

function Painel() {
  const { data: me } = useQuery(meQuery);
  const { data: demands = [] } = useQuery(demandsQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const { data: handovers = [] } = useQuery(handoversQuery);
  const shift = useCurrentShift();
  const today = useMemo(() => new Date(), []);
  const { data: allCheckins = [] } = useQuery(
    checkinsQuery(startOfDay(today).toISOString(), endOfDay(today).toISOString()),
  );
  const checkins = allCheckins.filter((c) => c.status !== "cancelado");

  const manager = isManager(me?.role);
  const scoped = manager
    ? demands
    : demands.filter((d) => d.assigned_to === me?.id || d.created_by === me?.id || !d.assigned_to);

  const open = scoped.filter((d) => d.status === "aberta");
  const progress = scoped.filter((d) => d.status === "em_andamento");
  const pending = scoped.filter((d) => d.status === "pendente");
  const doneToday = scoped.filter(
    (d) => d.status === "finalizada" && d.finalized_at && new Date(d.finalized_at) >= startOfDay(today),
  );
  const urgent = scoped
    .filter((d) => d.status !== "finalizada" && (d.priority === "urgente" || d.priority === "alta"))
    .slice(0, 6);
  const toReceive = handovers.filter((h) => h.status === "enviado" && h.from_user !== me?.id);
  const pendingCheckins = checkins.filter((c) => c.status === "previsto" || c.status === "atrasado");
  const todoCheckins = checkins.filter((c) => isCheckinOpen(c.status));
  const doneCheckins = checkins.filter((c) => c.status === "realizado");

  const firstName = (me?.profile?.full_name || me?.email || "").split(" ")[0];
  const { data: todayShifts = [] } = useTodayShifts();
  const periodOf = new Map(todayShifts.map((s) => [s.user_id, s.period]));
  const frontline = team.filter((t) => isFrontline(t.role));
  const notDeclared = frontline.filter((t) => !periodOf.has(t.id));

  const load = useMemo(() => {
    const active = demands.filter((d) => d.status !== "finalizada");
    return team
      .filter((t) => t.role)
      .map((t) => ({
        member: t,
        count: active.filter((d) => d.assigned_to === t.id).length,
      }))
      .sort((a, b) => b.count - a.count);
  }, [demands, team]);

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <PageHeader
        title={`Olá, ${firstName}`}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {format(today, "EEEE, d 'de' MMMM", { locale: ptBR })} ·{" "}
            <ShiftBadge shift={shift} withHours /> · Visão {me?.role ? ROLE_LABEL[me.role] : ""}
          </span>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/operacao/relatorios">
                <BarChart3 /> Relatórios
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/operacao/repasse">
                <Repeat2 /> Repassar turno
              </Link>
            </Button>
          </div>
        }
      />

      {toReceive.length > 0 ? (
        <Link
          to="/operacao/repasse"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm"
        >
          <span className="flex items-center gap-2 font-semibold">
            <Repeat2 className="size-4 text-primary" />
            {toReceive.length} repasse(s) de turno aguardando recebimento
          </span>
          <ArrowRight className="size-4 text-primary" />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label="Abertas" value={open.length} tone="text-status-open" />
        <Kpi label="Em andamento" value={progress.length} tone="text-status-progress" />
        <Kpi label="Pendentes" value={pending.length} tone="text-status-pending" />
        <Kpi label="Finalizadas hoje" value={doneToday.length} tone="text-status-done" />
        <Kpi label="Check-ins hoje" value={checkins.length} tone="text-foreground" />
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Registrar demanda
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {CATEGORY_ORDER.map((c) => {
            const Icon = CATEGORY_ICON[c];
            return (
              <Link
                key={c}
                to="/operacao/demandas/nova"
                search={{ categoria: c }}
                className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-surface-raised"
              >
                <Icon className="size-5 text-primary" />
                <div className="mt-3 text-sm font-semibold leading-tight">{CATEGORY_LABEL[c]}</div>
                <div className="mt-1 text-xs text-muted-foreground">{CATEGORY_HINT[c]}</div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <AlertTriangle className="size-4 text-priority-urgent" /> Prioridades
            </h2>
            <Link to="/operacao/demandas" className="text-sm font-medium text-primary">
              Ver todas
            </Link>
          </div>
          {urgent.length === 0 ? (
            <Empty text="Nenhuma demanda urgente ou alta em aberto." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {urgent.map((d) => (
                <DemandCard key={d.id} demand={d} team={team} />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold">
                <CalendarCheck className="size-4 text-primary" /> Check-ins a realizar hoje
              </h3>
              <Link to="/operacao/checkins" className="text-xs font-medium text-primary">
                Abrir
              </Link>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {pendingCheckins.length} aguardando chegada
            </p>
            <ul className="mt-3 space-y-2">
              {todoCheckins.slice(0, 6).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="font-mono text-xs text-muted-foreground">
                      {format(new Date(c.checkin_at), "HH:mm")}
                    </span>{" "}
                    {c.guest_name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {CHECKIN_STATUS_LABEL[c.status]}
                  </span>
                </li>
              ))}
              {todoCheckins.length === 0 ? (
                <li className="text-sm text-muted-foreground">
                  {checkins.length ? "Todos os check-ins de hoje foram concluídos." : "Nenhum check-in hoje."}
                </li>
              ) : todoCheckins.length > 6 ? (
                <li className="text-xs text-muted-foreground">+ {todoCheckins.length - 6} outros</li>
              ) : null}
            </ul>
          </div>

          <div className="rounded-xl border border-status-done/40 bg-card p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold">
                <CheckCheck className="size-4 text-status-done" /> Check-ins concluídos
              </h3>
              <span className="font-mono text-sm text-status-done">
                {doneCheckins.length}/{checkins.length}
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {doneCheckins.slice(0, 6).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="font-mono text-xs text-muted-foreground">
                      {format(new Date(c.checkin_at), "HH:mm")}
                    </span>{" "}
                    {c.guest_name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{c.property}</span>
                </li>
              ))}
              {doneCheckins.length === 0 ? (
                <li className="text-sm text-muted-foreground">Nenhum concluído ainda hoje.</li>
              ) : doneCheckins.length > 6 ? (
                <li className="text-xs text-muted-foreground">+ {doneCheckins.length - 6} outros</li>
              ) : null}
            </ul>
          </div>

          {manager ? (
            <div className="rounded-xl border bg-card p-4">
              <h3 className="flex items-center gap-2 font-semibold">
                <Users className="size-4 text-primary" /> Carga da equipe
              </h3>
              <ul className="mt-3 space-y-2">
                {load.map(({ member, count }) => (
                  <li key={member.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">
                      {nameOf(team, member.id)}{" "}
                      <span className="text-xs text-muted-foreground">
                        {member.role ? ROLE_LABEL[member.role] : ""}
                      </span>
                    </span>
                    <span className="font-mono text-primary">{count}</span>
                  </li>
                ))}
              </ul>
              {me?.role === "master" ? (
                <Button asChild variant="soft" size="sm" className="mt-4 w-full">
                  <Link to="/operacao/equipe">Gerenciar equipe</Link>
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-xl border bg-card p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Clock className="size-4 text-primary" /> Turnos de hoje
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Expediente {shiftHoursLabel("day")} · operadores e estagiários
            </p>
            <div className="mt-3 space-y-3">
              {WORK_PERIOD_ORDER.map((p) => {
                const people = frontline.filter((t) => periodOf.get(t.id) === p);
                return (
                  <div key={p}>
                    <div className="text-xs font-semibold text-primary">{workPeriodLabel(p)}</div>
                    <div className="mt-0.5 text-sm">
                      {people.length ? people.map((t) => nameOf(team, t.id)).join(", ") : (
                        <span className="text-muted-foreground">Ninguém</span>
                      )}
                    </div>
                  </div>
                );
              })}
              {notDeclared.length ? (
                <div>
                  <div className="text-xs font-semibold text-muted-foreground">Ainda não informaram</div>
                  <div className="mt-0.5 text-sm text-muted-foreground">
                    {notDeclared.map((t) => nameOf(team, t.id)).join(", ")}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-card">
      <div className={`font-display text-3xl font-bold ${tone}`}>{value}</div>
      <div className="mt-1 text-xs font-medium text-muted-foreground">{label}</div>
    </div>
  );
}
