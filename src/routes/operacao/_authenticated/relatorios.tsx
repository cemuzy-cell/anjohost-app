import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BarChart3, CalendarCheck, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { checkinsQuery, demandsReportQuery, nameOf, teamQuery } from "@/modules/operacao/lib/data";
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  OUTCOME_LABEL,
  OUTCOME_ORDER,
} from "@/modules/operacao/lib/constants";
import {
  REPORT_PERIOD_LABEL,
  movePeriod,
  periodRange,
  summarizeCheckins,
  summarizeDemands,
  type ReportPeriod,
} from "@/modules/operacao/lib/reports";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { CATEGORY_ICON } from "@/modules/operacao/components/badges";
import { Button } from "@/modules/operacao/components/ui/button";
import { cn } from "@/modules/operacao/lib/utils";

export const Route = createFileRoute("/operacao/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios · Operação Dia e Noite" },
      { name: "description", content: "Relatórios diários, semanais e mensais de check-ins e demandas da Anjo Host." },
      { property: "og:title", content: "Relatórios · Operação Dia e Noite" },
      { property: "og:description", content: "Check-ins e demandas por dia, semana e mês." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Relatorios,
});

const PERIODS: ReportPeriod[] = ["dia", "semana", "mes"];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayLabel = (d: Date) => cap(format(d, "EEE dd/MM", { locale: ptBR }));

function Relatorios() {
  const [kind, setKind] = useState<ReportPeriod>("dia");
  const [anchor, setAnchor] = useState(() => new Date());
  const range = useMemo(() => periodRange(kind, anchor), [kind, anchor]);
  const fromIso = range.from.toISOString();
  const toIso = range.to.toISOString();

  const { data: team = [] } = useQuery(teamQuery);
  const { data: checkins = [], isLoading: ciLoading } = useQuery(checkinsQuery(fromIso, toIso));
  const { data: demands, isLoading: dLoading } = useQuery(demandsReportQuery(fromIso, toIso));

  const ci = useMemo(() => summarizeCheckins(checkins, range.days), [checkins, range.days]);
  const dm = useMemo(
    () => summarizeDemands(demands?.created ?? [], demands?.finalized ?? [], range.days),
    [demands, range.days],
  );
  const pct = ci.total ? Math.round((ci.done / ci.total) * 100) : 0;
  const multiDay = range.days.length > 1;

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <PageHeader title="Relatórios" subtitle="Check-ins e demandas por dia, semana ou mês" />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border bg-card p-1">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setKind(p)}
              className={cn(
                "rounded-md px-4 py-1.5 text-sm font-semibold transition-colors",
                kind === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {REPORT_PERIOD_LABEL[p]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setAnchor((a) => movePeriod(kind, a, -1))} aria-label="Período anterior">
            <ChevronLeft />
          </Button>
          <div className="min-w-[220px] text-center font-display font-semibold">{cap(range.label)}</div>
          <Button variant="outline" size="icon" onClick={() => setAnchor((a) => movePeriod(kind, a, 1))} aria-label="Próximo período">
            <ChevronRight />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAnchor(new Date())}>
            {kind === "dia" ? "Hoje" : kind === "semana" ? "Esta semana" : "Este mês"}
          </Button>
        </div>
      </div>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <CalendarCheck className="size-4 text-primary" /> Check-ins
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Check-ins" value={ci.total} loading={ciLoading} />
          <Stat label={`Realizados · ${pct}%`} value={ci.done} tone="text-status-done" loading={ciLoading} />
          <Stat label="A realizar" value={ci.open} tone="text-status-open" loading={ciLoading} />
          <Stat label="Com problema" value={ci.problem} tone="text-priority-urgent" loading={ciLoading} />
          <Stat label="Presenciais" value={ci.inPerson} loading={ciLoading} />
          <Stat label="Documentos recebidos" value={ci.docs} loading={ciLoading} />
          <Stat label="Senha recebida pelo hóspede" value={ci.codeReceived} loading={ciLoading} />
          <Stat label="Cancelados" value={ci.canceled} tone="text-muted-foreground" loading={ciLoading} />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
          {multiDay ? (
            <Panel title="Por dia" hint="Realizados / total">
              <ul className="space-y-1.5">
                {ci.perDay.map((d) => (
                  <BarRow
                    key={d.day.toISOString()}
                    label={dayLabel(d.day)}
                    value={d.done}
                    total={d.total}
                    text={`${d.done}/${d.total}`}
                  />
                ))}
              </ul>
            </Panel>
          ) : (
            <Panel title="Andamento do dia">
              <BarRow label="Realizados" value={ci.done} total={ci.total} text={`${ci.done}/${ci.total}`} />
            </Panel>
          )}
          <Panel title="Presenciais por responsável" hint="Realizados / total">
            {ci.byAssignee.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum presencial com responsável.</p>
            ) : (
              <ul className="space-y-1.5">
                {ci.byAssignee.map((r) => (
                  <BarRow key={r.id} label={nameOf(team, r.id)} value={r.done} total={r.total} text={`${r.done}/${r.total}`} />
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          <ClipboardList className="size-4 text-primary" /> Demandas
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Registradas" value={dm.created} loading={dLoading} />
          <Stat label="Finalizadas" value={dm.finalized} tone="text-status-done" loading={dLoading} />
          <Stat label="Ainda em aberto" value={dm.stillOpen} tone="text-status-open" hint="das registradas" loading={dLoading} />
          <Stat label="Pendentes" value={dm.pending} tone="text-status-pending" hint="das registradas" loading={dLoading} />
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Panel title="Por categoria" hint="Registradas · Finalizadas">
            <ul className="space-y-2">
              {CATEGORY_ORDER.map((c) => {
                const row = dm.byCategory.get(c) ?? { created: 0, finalized: 0 };
                const Icon = CATEGORY_ICON[c];
                return (
                  <li key={c} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2">
                      <Icon className="size-4 text-primary" /> {CATEGORY_LABEL[c]}
                    </span>
                    <span className="font-mono">
                      {row.created} <span className="text-muted-foreground">·</span>{" "}
                      <span className="text-status-done">{row.finalized}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <div className="space-y-4">
            <Panel title="Resultado das finalizadas">
              <ul className="space-y-1.5">
                {OUTCOME_ORDER.map((o) => (
                  <BarRow
                    key={o}
                    label={OUTCOME_LABEL[o]}
                    value={dm.byOutcome.get(o) ?? 0}
                    total={dm.finalized}
                    text={String(dm.byOutcome.get(o) ?? 0)}
                  />
                ))}
              </ul>
            </Panel>
            <Panel title="Quem finalizou">
              {dm.byFinisher.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma demanda finalizada.</p>
              ) : (
                <ul className="space-y-1.5">
                  {dm.byFinisher.map((r) => (
                    <BarRow key={r.id} label={nameOf(team, r.id)} value={r.count} total={dm.finalized} text={String(r.count)} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        {multiDay ? (
          <Panel title="Por dia" hint="Registradas · Finalizadas" className="mt-4">
            <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
              {dm.perDay.map((d) => (
                <li key={d.day.toISOString()} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {dayLabel(d.day)}
                  </span>
                  <span className="font-mono">
                    {d.created} <span className="text-muted-foreground">·</span>{" "}
                    <span className="text-status-done">{d.finalized}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}
      </section>

      <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
        <BarChart3 className="size-3.5" /> Semanas de segunda a domingo. Demandas finalizadas contam no dia em que foram
        finalizadas, mesmo que registradas antes.
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "text-foreground",
  hint,
  loading,
}: {
  label: string;
  value: number;
  tone?: string;
  hint?: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-card">
      <div className={cn("font-display text-3xl font-bold", tone)}>{loading ? "–" : value}</div>
      <div className="mt-1 text-xs font-medium text-muted-foreground">
        {label}
        {hint ? <span className="block text-[11px] opacity-70">{hint}</span> : null}
      </div>
    </div>
  );
}

function Panel({
  title,
  hint,
  className,
  children,
}: {
  title: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-4", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

function BarRow({ label, value, total, text }: { label: string; value: number; total: number; text: string }) {
  const w = total ? Math.round((value / total) * 100) : 0;
  return (
    <li className="grid grid-cols-[minmax(0,190px)_1fr_56px] items-center gap-3 text-sm">
      <span className="truncate text-muted-foreground" title={label}>{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${w}%` }} />
      </span>
      <span className="text-right font-mono text-xs">{text}</span>
    </li>
  );
}
