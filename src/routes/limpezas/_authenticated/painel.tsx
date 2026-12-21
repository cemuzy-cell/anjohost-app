import { locale } from "@/lib/i18n";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, MapPin, Plus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/limpezas/components/ui/dialog";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import {
  DEFAULT_CHECKLIST,
  brl,
  fmtDate,
  isoDate,
  useApartments,
  useMe,
  usePrices,
  useTeam,
} from "@/modules/limpezas/lib/app";
import { useSettings } from "@/modules/limpezas/lib/settings";
import { useClearance } from "@/modules/limpezas/lib/training";
import { CleaningAssigneeOptions } from "@/modules/limpezas/components/CleaningAssigneeOptions";
import { cleaningInTab, redistributableCleanings } from "@/modules/limpezas/lib/company-team";

export const Route = createFileRoute("/limpezas/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Calendário de limpezas — Anjo Host" },
      { name: "description", content: "Calendário semanal de limpezas da Anjo Host." },
      { property: "og:title", content: "Calendário de limpezas — Anjo Host" },
      { property: "og:description", content: "Calendário semanal de limpezas da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Painel,
});

const DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const LANE = ["bg-primary", "bg-wine", "bg-success", "bg-warning", "bg-muted-foreground", "bg-wine-deep"];

function startOfWeek(d: Date) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}

function useCleanings(from: string, to: string) {
  return useQuery({
    queryKey: ["cleanings", from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cleanings")
        .select("*, apartments(name, neighborhood, address, size, company_id)")
        .gte("scheduled_date", from)
        .lte("scheduled_date", to)
        .order("scheduled_date")
        .order("scheduled_time");
      if (error) throw error;
      return data;
    },
  });
}

function Painel() {
  const { data: me } = useMe();
  const [view, setView] = useState<"dias" | "semana">("dias");
  const [mine, setMine] = useState(false);
  if (me?.role === "cleaner") return <CleanerHome />;
  const workToggle = me?.isCleaningSupervisor ? <div className="mb-4 flex gap-2"><Button variant={mine ? "outline" : "default"} onClick={() => setMine(false)}>Escala dos clientes</Button><Button variant={mine ? "default" : "outline"} onClick={() => setMine(true)}>Minhas limpezas</Button></div> : null;
  if (me?.role === "maintenance") return <Navigate to="/limpezas/chamados" replace />;
  const canEdit = me?.role === "supervisor" || me?.role === "operator";
  const toggle = (
    <div className="flex items-center rounded-full border bg-card p-1 text-sm">
      {(["dias", "semana"] as const).map((v) => (
        <button key={v} onClick={() => setView(v)} className={`rounded-full px-3 py-1 font-medium ${view === v ? "bg-primary text-primary-foreground" : ""}`}>
          {v === "dias" ? "Hoje e amanhã" : "Semana"}
        </button>
      ))}
    </div>
  );
  return <>{workToggle}{mine && me?.isCleaningSupervisor ? <CleanerHome /> : view === "dias" ? <DayCalendar canEdit={canEdit} toggle={toggle} /> : <WeekCalendar canEdit={canEdit} toggle={toggle} />}</>;
}

function DayCalendar({ canEdit, toggle }: { canEdit: boolean; toggle: React.ReactNode }) {
  const { data: me } = useMe();
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const days = [start, new Date(start.getTime() + 86400000)];
  const from = isoDate(days[0]!);
  const to = isoDate(days[1]!);
  const { data: all = [] } = useCleanings(from, to);
  const [tab, setTab] = useState<string>(canEdit ? "pendentes" : "agendada");
  const active = all.filter((c) => c.status !== "cancelada");
  const cleanings = active.filter((c) => cleaningInTab(c, tab));
  const { data: team = [] } = useTeam();
  const cleaners = team;
  const nameOf = (id: string | null) => team.find((t) => t.id === id)?.full_name ?? "Sem faxineira";
  const today = isoDate(new Date());
  const shift = (n: number) => setStart(new Date(start.getTime() + n * 86400000));
  const label = (iso: string) =>
    iso === today ? "Hoje" : iso === isoDate(new Date(Date.now() + 86400000)) ? "Amanhã" : iso === isoDate(new Date(Date.now() - 86400000)) ? "Ontem" : "";

  return (
    <>
      <PageHeader eyebrow={`${fmtDate(from)} e ${fmtDate(to)}`} title="Calendário de limpezas">
        {toggle}
        <div className="flex items-center rounded-full border bg-card p-1">
          <button className="rounded-full p-1.5 hover:bg-accent" onClick={() => shift(-1)} aria-label="Dia anterior"><ChevronLeft className="size-4" /></button>
          <button className="px-3 text-sm font-medium" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setStart(d); }}>Hoje</button>
          <button className="rounded-full p-1.5 hover:bg-accent" onClick={() => shift(1)} aria-label="Próximo dia"><ChevronRight className="size-4" /></button>
        </div>
        <Input type="date" className="h-9 w-auto rounded-full" value={from} onChange={(e) => e.target.value && setStart(new Date(e.target.value + "T00:00:00"))} />
        {me?.role === "supervisor" && <NewCleaningDialog />}
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-2">
        {(canEdit ? [["pendentes", "Pendentes"], ["repassadas", "Faxinas repassadas"], ["solicitada", "Solicitadas"], ["em_andamento", "Em andamento"], ["concluida", "Concluídas"]] : [["agendada", "Agendadas"], ["solicitada", "Solicitadas"], ["em_andamento", "Em andamento"], ["concluida", "Concluídas"]]).map(([k, l]) => (
          <Button key={k} onClick={() => k && setTab(k)} variant={tab === k ? "default" : "outline"} className="rounded-full">
            {l} <span className="opacity-70">({active.filter((c) => cleaningInTab(c, k ?? "")).length})</span>
          </Button>
        ))}
      </div>

      {canEdit && tab !== "concluida" && <AssignPanel cleanings={cleanings} cleaners={cleaners} />}

      <div className="grid gap-6 md:grid-cols-2">
        {days.map((d) => {
          const iso = isoDate(d);
          const list = cleanings.filter((c) => c.scheduled_date === iso);
          return (
            <section key={iso} className={`panel p-4 ${iso === today ? "ring-2 ring-primary/40" : ""}`}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-xl font-bold">{label(iso) || d.toLocaleDateString(locale(), { weekday: "long" })}</h2>
                <span className="text-sm text-muted-foreground">{d.toLocaleDateString(locale(), { day: "2-digit", month: "long" })} · {list.length} limpezas</span>
              </div>
              {list.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma limpeza.</p>
              ) : (
                <div className="space-y-2">
                  {list.map((c) => (
                    <Link key={c.id} to="/limpezas/limpeza/$id" params={{ id: c.id }} className="flex items-center gap-3 rounded-xl border bg-card p-3 hover:shadow-soft">
                      <span className="w-12 text-sm font-semibold">{c.scheduled_time?.slice(0, 5) ?? "--:--"}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{c.apartments?.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{c.cleaning_type} · {nameOf(c.cleaner_id)}</p>
                      </div>
                      <StatusBadge status={c.status} />
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function WeekCalendar({ canEdit, toggle }: { canEdit: boolean; toggle: React.ReactNode }) {
  const { data: me } = useMe();
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date()));
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(anchor.getTime() + i * 86400000)),
    [anchor],
  );
  const from = isoDate(days[0]!);
  const to = isoDate(days[6]!);
  const { data: allWeek = [] } = useCleanings(from, to);
  const cleanings = allWeek.filter((c) => c.status !== "cancelada");
  const { data: team = [] } = useTeam();
  const cleaners = team.filter((t) => t.roles.includes("cleaner"));
  const colorOf = (id: string | null) => {
    const i = cleaners.findIndex((c) => c.id === id);
    return i < 0 ? "bg-blush" : LANE[i % LANE.length];
  };
  const nameOf = (id: string | null) => team.find((t) => t.id === id)?.full_name ?? "Sem faxineira";
  const today = isoDate(new Date());

  const done = cleanings.filter((c) => c.status === "concluida").length;
  const unassigned = cleanings.filter((c) => !c.cleaner_id && c.status !== "cancelada").length;
  const revenue = cleanings.filter((c) => c.status !== "cancelada").reduce((s, c) => s + Number(c.price), 0);

  return (
    <>
      <PageHeader eyebrow={`Semana ${fmtDate(from)} – ${fmtDate(to)}`} title="Calendário de limpezas">
        {toggle}
        <div className="flex items-center rounded-full border bg-card p-1">
          <button className="rounded-full p-1.5 hover:bg-accent" onClick={() => setAnchor(new Date(anchor.getTime() - 7 * 86400000))} aria-label="Semana anterior">
            <ChevronLeft className="size-4" />
          </button>
          <button className="px-3 text-sm font-medium" onClick={() => setAnchor(startOfWeek(new Date()))}>
            Hoje
          </button>
          <button className="rounded-full p-1.5 hover:bg-accent" onClick={() => setAnchor(new Date(anchor.getTime() + 7 * 86400000))} aria-label="Próxima semana">
            <ChevronRight className="size-4" />
          </button>
        </div>
        {me?.role === "supervisor" && <NewCleaningDialog />}
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Limpezas na semana" value={String(cleanings.length)} />
        <Kpi label="Concluídas" value={`${done}`} tone="text-success" />
        <Kpi label="Sem faxineira" value={`${unassigned}`} tone={unassigned ? "text-primary" : ""} />
        {me?.isMaster && !me.preview ? <Kpi label="Valor da semana" value={brl(revenue)} /> : <Kpi label="Pendentes" value={`${cleanings.length - done}`} />}
      </div>

      {canEdit && <AssignPanel cleanings={cleanings} cleaners={team} />}

      <div className="panel overflow-x-auto">
        <div className="grid min-w-[900px] grid-cols-7 divide-x">
          {days.map((d, i) => {
            const iso = isoDate(d);
            const list = cleanings.filter((c) => c.scheduled_date === iso);
            const isToday = iso === today;
            return (
              <div key={iso} className={`min-h-[360px] ${isToday ? "bg-secondary/60" : ""}`}>
                <div className="border-b px-3 py-2.5 text-center">
                  <div className={`text-[10px] font-semibold uppercase tracking-widest ${isToday ? "text-primary" : "text-muted-foreground"}`}>
                    {DAYS[i]}
                  </div>
                  <div className={`font-display text-xl font-bold ${isToday ? "text-primary" : ""}`}>{d.getDate()}</div>
                </div>
                <div className="space-y-2 p-2">
                  {list.map((c) => (
                    <Link
                      key={c.id}
                      to="/limpezas/limpeza/$id"
                      params={{ id: c.id }}
                      className="block rounded-xl border bg-card p-2.5 transition-shadow hover:shadow-soft"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`size-2 shrink-0 rounded-full ${colorOf(c.cleaner_id)}`} />
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          {c.scheduled_time?.slice(0, 5) ?? "--:--"}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-semibold leading-tight">{c.apartments?.name}</div>
                      <div className="text-[11px] text-muted-foreground">{nameOf(c.cleaner_id)}</div>
                      <div className="mt-1.5"><StatusBadge status={c.status} /></div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {cleaners.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t px-4 py-3">
            <span className="eyebrow">Equipe</span>
            {cleaners.map((c, i) => (
              <span key={c.id} className="flex items-center gap-1.5 text-xs">
                <span className={`size-2.5 rounded-full ${LANE[i % LANE.length]}`} />
                {c.full_name}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Kpi({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`font-display text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

export function NewCleaningDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: apts = [] } = useApartments();
  const { data: me } = useMe();
  const isMaster = !!me?.isMaster;
  const { data: prices = [] } = usePrices(isMaster);
  const { data: typeList = [] } = useQuery({
    queryKey: ["cleaning_types"],
    queryFn: async () => ((await supabase.rpc("cleaning_types")).data as string[] | null) ?? [],
  });
  const { data: team = [] } = useTeam();
  const { data: settings } = useSettings();
  const types = typeList.length ? typeList : ["Check-out"];
  const [form, setForm] = useState({
    apartment_id: "",
    scheduled_date: isoDate(new Date()),
    scheduled_time: "11:00",
    cleaning_type: "Check-out",
    cleaner_id: "",
  });
  const apt = apts.find((a) => a.id === form.apartment_id);
  const price = prices.find((p) => p.size === apt?.size && p.cleaning_type === form.cleaning_type);
  const { data: ownPrice } = useQuery({
    queryKey: ["apartment_price", form.apartment_id],
    enabled: isMaster && !!form.apartment_id,
    queryFn: async () =>
      (await supabase.from("apartment_prices").select("price").eq("apartment_id", form.apartment_id).maybeSingle()).data?.price ?? null,
  });
  const shownPrice =
    ownPrice != null
      ? form.cleaning_type.toLowerCase().startsWith("repasse") ? Number(ownPrice) / 2 : Number(ownPrice)
      : apt?.with_laundry ? price?.price_laundry : price?.price;

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("cleanings").insert({
        apartment_id: form.apartment_id,
        scheduled_date: form.scheduled_date,
        scheduled_time: form.scheduled_time || null,
        cleaning_type: form.cleaning_type,
        cleaner_id: form.cleaner_id || null,
        checklist: (settings?.checklist ?? DEFAULT_CHECKLIST).map((label) => ({ label, done: false })),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Limpeza agendada");
      qc.invalidateQueries({ queryKey: ["cleanings"] });
      setOpen(false);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const sel = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full"><Plus className="size-4" /> Nova limpeza</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Agendar limpeza</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.apartment_id) {
              toast.error("Escolha o apartamento");
              return;
            }
            create.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label>Apartamento</Label>
            <select className={sel} value={form.apartment_id} onChange={(e) => setForm({ ...form, apartment_id: e.target.value })}>
              <option value="">Selecione…</option>
              {apts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Data</Label>
              <Input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Horário</Label>
              <Input type="time" value={form.scheduled_time} onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Tipo de limpeza</Label>
            <select className={sel} value={form.cleaning_type} onChange={(e) => setForm({ ...form, cleaning_type: e.target.value })}>
              {types.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Responsável pela limpeza</Label>
            <select className={sel} value={form.cleaner_id} onChange={(e) => setForm({ ...form, cleaner_id: e.target.value })}>
              <option value="">Definir depois</option>
              <CleaningAssigneeOptions team={team} companyId={apt?.company_id} isMaster={isMaster && !me?.preview} />
            </select>
          </div>
          {isMaster && <div className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3">
            <span className="text-sm text-muted-foreground">Preço (tabela)</span>
            <span className="font-display text-xl font-bold text-wine">{brl(shownPrice)}</span>
          </div>}
          <Button type="submit" className="w-full rounded-full" disabled={create.isPending}>Agendar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CleanerHome() {
  const today = isoDate(new Date());
  const until = isoDate(new Date(Date.now() + 14 * 86400000));
  const from = isoDate(new Date(Date.now() - 2 * 86400000));
  const { data: me } = useMe();
  const { data = [] } = useCleanings(from, until);
  const { data: settings } = useSettings();
  const { data: clearance, isSuccess: clearanceLoaded } = useClearance(me?.user.id);
  const mine = data.filter((c) => c.cleaner_id === me?.user.id && c.status !== "cancelada");
  const todayList = mine.filter((c) => c.scheduled_date === today);
  const next = mine.filter((c) => c.scheduled_date > today);

  const Card = ({ c }: { c: (typeof mine)[number] }) => {
    const list = (c.checklist as { done: boolean }[]) ?? [];
    const pct = list.length ? Math.round((list.filter((x) => x.done).length / list.length) * 100) : 0;
    return (
      <Link to="/limpezas/limpeza/$id" params={{ id: c.id }} className="panel block p-5 transition-shadow hover:shadow-soft">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xl font-bold">{c.apartments?.name}</h3>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-3.5" /> {c.apartments?.neighborhood || c.apartments?.address || "—"}
            </p>
          </div>
          <StatusBadge status={c.status} />
        </div>
        <div className="mt-3 flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1"><Clock className="size-3.5" /> {fmtDate(c.scheduled_date)} · {c.scheduled_time?.slice(0, 5) ?? "--:--"}</span>
          <span className="text-muted-foreground">{c.cleaning_type}</span>
          {settings?.perms.show_pay && <span className="ml-auto font-semibold">{brl(c.cleaner_pay)}</span>}
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-blush">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Checklist {pct}%</p>
      </Link>
    );
  };

  return (
    <>
      <PageHeader eyebrow="Visão limpeza" title={`Olá, ${me?.profile?.full_name?.split(" ")[0] ?? ""}`} />
      {clearanceLoaded && !clearance && (
        <Link to="/limpezas/cursos" className="panel mb-6 block border-primary/40 bg-blush p-5 hover:shadow-soft">
          <div className="font-display text-lg font-bold text-wine">Falta pouco para você receber limpezas</div>
          <p className="mt-1 text-sm text-muted-foreground">Faça os cursos da Anjo Host e assine seu contrato pelo gov.br. Assim que terminar, seu acesso é liberado na hora.</p>
          <span className="mt-3 inline-block rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">Ir para cursos e contrato</span>
        </Link>
      )}
      <h2 className="mb-3 text-xl font-bold">Hoje</h2>
      {todayList.length === 0 ? (
        <p className="panel p-6 text-sm text-muted-foreground">Nenhuma limpeza para hoje.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">{todayList.map((c) => <Card key={c.id} c={c} />)}</div>
      )}
      <h2 className="mb-3 mt-8 text-xl font-bold">Próximas</h2>
      {next.length === 0 ? (
        <p className="panel p-6 text-sm text-muted-foreground">Nada agendado nos próximos dias.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{next.map((c) => <Card key={c.id} c={c} />)}</div>
      )}
    </>
  );
}

type AssignRow = { id: string; cleaner_id: string | null; status: string; scheduled_date: string; scheduled_time: string | null; cleaning_type: string; apartments: { name: string; company_id: string | null } | null };

function AssignPanel({ cleanings, cleaners }: { cleanings: AssignRow[]; cleaners: { id: string; full_name: string | null; roles: string[]; cleared: boolean; companyIds: string[] }[] }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const pending = redistributableCleanings(cleanings);
  const unassigned = pending.filter(c => !c.cleaner_id).length;
  const assign = useMutation({
    mutationFn: async ({ id, cleaner_id }: { id: string; cleaner_id: string | null }) => {
      const { error } = await supabase.rpc("assign_company_cleaning", { _cleaning: id, ...(cleaner_id ? { _cleaner: cleaner_id } : {}) });
      if (error) throw error;
    },
    onSuccess: (_, variables) => { qc.invalidateQueries({ queryKey: ["cleanings"] }); qc.invalidateQueries({ queryKey: ["cleaning"] }); toast.success(variables.cleaner_id ? "Responsável designada" : "Faxina retornou às pendentes"); },
    onError: (e) => toast.error((e as Error).message),
  });
  if (!pending.length) return null;
  return (
    <section className="panel mb-6 p-5">
      <span className="eyebrow">Distribuir e repassar limpezas · {unassigned} sem responsável</span>
      <div className="mt-3 divide-y">
        {pending.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{c.apartments?.name ?? "Apartamento"}</p>
              <p className="text-xs text-muted-foreground">{fmtDate(c.scheduled_date)} · {c.scheduled_time?.slice(0, 5) ?? "--:--"} · {c.cleaning_type}</p>
            </div>
            <select
              className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm sm:w-64"
              aria-label={`Responsável pela limpeza de ${c.apartments?.name ?? "Apartamento"}`}
              value={c.cleaner_id ?? ""}
              disabled={assign.isPending}
              onChange={(e) => e.target.value && assign.mutate({ id: c.id, cleaner_id: e.target.value })}
            >
              <option value="">Escolher responsável…</option>
              <CleaningAssigneeOptions team={cleaners} companyId={c.apartments?.company_id} keepId={c.cleaner_id} isMaster={!!me?.isMaster && !me.preview} />
            </select>
            {c.cleaner_id && <Button variant="outline" disabled={assign.isPending} onClick={() => assign.mutate({ id: c.id, cleaner_id: null })}>
              <Undo2 className="size-4" /> Retornar para pendente
            </Button>}
          </div>
        ))}
      </div>
    </section>
  );
}
