import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { addDays, endOfDay, format, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { z } from "zod";
import { toast } from "sonner";
import {
  BellRing,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  FileQuestion,
  FileX2,
  Home,
  Hourglass,
  KeyRound,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { codeStep, isSameDayBooking, isValidArrivalTime } from "@/modules/operacao/lib/checkin-rules";
import type { Checkin } from "@/modules/operacao/lib/data";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { checkinsQuery, meQuery, nameOf, teamQuery, type TeamMember } from "@/modules/operacao/lib/data";
import { getGuestyStatus, syncGuestyCheckins } from "@/modules/operacao/lib/guesty.functions";
import {
  CHECKIN_STATUS_LABEL,
  ROLE_LABEL,
  TEAM_LABEL,
  TEAM_ORDER,
  isFrontline,
  workHoursLabel,
  workPeriodLabel,
  isManager,
  type CheckinStatus,
} from "@/modules/operacao/lib/constants";
import { useTodayShifts } from "@/modules/operacao/components/daily-shift";
import { Switch } from "@/modules/operacao/components/ui/switch";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import { AiTextField, aiContext } from "@/modules/operacao/components/ai-text-field";
import { GuestPhone } from "@/modules/operacao/components/guest-phone";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/operacao/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";
import { cn } from "@/modules/operacao/lib/utils";

export const Route = createFileRoute("/operacao/_authenticated/checkins")({
  head: () => ({ meta: [{ title: "Check-ins · Operação Dia e Noite" }] }),
  component: CheckinsPage,
});

const tone: Record<CheckinStatus, string> = {
  previsto: "text-status-open",
  realizado: "text-status-done",
  atrasado: "text-status-pending",
  problema: "text-priority-urgent",
  cancelado: "text-muted-foreground",
};

const schema = z.object({
  guest_name: z.string().trim().min(2, "Informe o hóspede").max(200),
  property: z.string().trim().max(200),
  date: z.string().min(1),
  time: z.string().min(1, "Informe o horário"),
  guests_count: z.string().optional(),
  notes: z.string().trim().max(2000),
});

function CheckinsPage() {
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const manager = isManager(me?.role);
  const [newInPerson, setNewInPerson] = useState(false);
  const [newAssignee, setNewAssignee] = useState<string>("none");
  const [onlyInPerson, setOnlyInPerson] = useState(false);
  const fetchStatus = useServerFn(getGuestyStatus);
  const runSync = useServerFn(syncGuestyCheckins);
  const { data: guesty } = useQuery({
    queryKey: ["guesty-status"],
    queryFn: () => fetchStatus(),
    refetchInterval: 60_000,
  });
  const syncedDays = useRef(new Map<string, number>());

  const sync = useMutation({
    mutationFn: async (opts?: { silent?: boolean }) => {
      const d = format(day, "yyyy-MM-dd");
      const res = await runSync({ data: { from: d, to: d } });
      syncedDays.current.set(d, Date.now());
      return { res, silent: opts?.silent };
    },
    onSuccess: ({ res, silent }) => {
      qc.invalidateQueries({ queryKey: ["checkins"] });
      qc.invalidateQueries({ queryKey: ["guesty-status"] });
      if (!res.ok) toast.error(res.error);
      else if (!silent) toast.success(`${res.imported} reserva(s) da Guesty atualizada(s)`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // The server syncs today and tomorrow every minute. Other days, or when the
  // automatic sync is behind, sync from here at most every 3 minutes.
  const syncMutate = sync.mutate;
  const lastSyncedAt = guesty?.lastSyncedAt;
  useEffect(() => {
    if (!guesty?.configured) return;
    const d = format(day, "yyyy-MM-dd");
    const serverFresh =
      lastSyncedAt && Date.now() - new Date(lastSyncedAt).getTime() < 3 * 60 * 1000;
    const near = Math.abs(startOfDay(new Date()).getTime() - day.getTime()) <= 86_400_000;
    if (serverFresh && near) return;
    const last = syncedDays.current.get(d) ?? 0;
    if (Date.now() - last > 3 * 60 * 1000) syncMutate({ silent: true });
  }, [day, guesty?.configured, lastSyncedAt, syncMutate]);
  const range = useMemo(
    () => [startOfDay(day).toISOString(), endOfDay(day).toISOString()] as const,
    [day],
  );
  const { data: list = [], isLoading } = useQuery({
    ...checkinsQuery(range[0], range[1]),
    refetchInterval: 30_000,
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: CheckinStatus }) => {
      const { error } = await supabase.from("checkins").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checkins"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const assign = useMutation({
    mutationFn: async (v: { id: string; in_person: boolean; assigned_to: string | null }) => {
      const { error } = await supabase
        .from("checkins")
        .update({ in_person: v.in_person, assigned_to: v.in_person ? v.assigned_to : null })
        .eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checkins"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const patch = useMutation({
    mutationFn: async ({
      id,
      ...v
    }: {
      id: string;
      guest_arrival_time?: string | null;
      code_sent?: boolean;
      code_received?: boolean;
      docs_requested?: boolean;
      docs_sent?: boolean;
      cleaning_done?: boolean;
    }) => {
      const now = new Date().toISOString();
      const by = me?.id ?? null;
      const update = {
        ...v,
        ...(v.code_sent === undefined
          ? {}
          : {
              code_sent_at: v.code_sent ? now : null,
              code_sent_by: v.code_sent ? by : null,
              // Un-sending the code also clears the guest's confirmation.
              ...(v.code_sent ? {} : { code_received: false, code_received_at: null, code_received_by: null }),
            }),
        ...(v.code_received === undefined
          ? {}
          : {
              code_received_at: v.code_received ? now : null,
              code_received_by: v.code_received ? by : null,
            }),
        ...(v.docs_requested === undefined
          ? {}
          : {
              docs_requested_at: v.docs_requested ? now : null,
              docs_requested_by: v.docs_requested ? by : null,
            }),
        ...(v.docs_sent === undefined
          ? {}
          : {
              docs_sent_at: v.docs_sent ? now : null,
              docs_checked_by: v.docs_sent ? by : null,
            }),
        ...(v.cleaning_done === undefined
          ? {}
          : {
              cleaning_done_at: v.cleaning_done ? now : null,
              cleaning_checked_by: v.cleaning_done ? by : null,
            }),
      };
      const { error } = await supabase.from("checkins").update(update).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checkins"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const add = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const { error } = await supabase.from("checkins").insert({
        guest_name: v.guest_name,
        property: v.property,
        checkin_at: new Date(`${v.date}T${v.time}`).toISOString(),
        guests_count: v.guests_count ? Number(v.guests_count) : null,
        notes: v.notes,
        ...(manager && newInPerson
          ? { in_person: true, assigned_to: newAssignee === "none" ? null : newAssignee }
          : {}),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["checkins"] });
      setOpen(false);
      setNewInPerson(false);
      setNewAssignee("none");
      toast.success("Check-in adicionado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = schema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos"); return; }
    add.mutate(parsed.data);
  }

  const [showCanceled, setShowCanceled] = useState(false);
  const [tab, setTab] = useState<"fazer" | "concluidos">("fazer");
  const active = list.filter((c) => c.status !== "cancelado");
  const canceledCount = list.length - active.length;
  const completed = active.filter((c) => c.status === "realizado");
  const todo = active.filter((c) => c.status !== "realizado");
  const canceled = list.filter((c) => c.status === "cancelado");
  const base = tab === "concluidos" ? completed : showCanceled ? [...todo, ...canceled] : todo;
  const visible = base
    .filter((c) => !onlyInPerson || c.in_person)
    .sort((a, b) => a.checkin_at.localeCompare(b.checkin_at));
  const inPersonCount = (tab === "concluidos" ? completed : todo).filter((c) => c.in_person).length;
  const done = completed.length;

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <PageHeader
        title="Check-ins"
        subtitle={`${done} de ${active.length} realizados`}
        action={
          <Button variant="brand" onClick={() => setOpen(true)}>
            <Plus /> Adicionar check-in
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <div className="flex items-start gap-3">
          <Link2 className="mt-0.5 size-4 shrink-0 text-primary" />
          <div>
            <div className="font-semibold">Integração Guesty</div>
            <p className="text-muted-foreground">
              {!guesty
                ? "Verificando conexão…"
                : !guesty.configured
                  ? "Aguardando as credenciais da Guesty."
                  : guesty.lastError
                    ? `Última tentativa falhou: ${guesty.lastError}`
                    : guesty.lastSyncedAt
                      ? `Reservas sincronizadas ${format(new Date(guesty.lastSyncedAt), "dd/MM 'às' HH:mm")}`
                      : "Conectada — ainda não sincronizada."}
            </p>
          </div>
        </div>
        {guesty?.configured ? (
          <Button variant="soft" size="sm" onClick={() => sync.mutate({})} disabled={sync.isPending}>
            <RefreshCw className={sync.isPending ? "animate-spin" : ""} />
            {sync.isPending ? "Sincronizando…" : "Sincronizar Guesty"}
          </Button>
        ) : null}
      </div>

      <div className="mb-4 flex items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setDay((d) => addDays(d, -1))} aria-label="Dia anterior">
          <ChevronLeft />
        </Button>
        <div className="min-w-[200px] text-center font-display font-semibold capitalize">
          {format(day, "EEEE, dd/MM", { locale: ptBR })}
        </div>
        <Button variant="outline" size="icon" onClick={() => setDay((d) => addDays(d, 1))} aria-label="Próximo dia">
          <ChevronRight />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setDay(startOfDay(new Date()))}>
          Hoje
        </Button>
        <Button
          variant={onlyInPerson ? "soft" : "ghost"}
          size="sm"
          className="ml-auto"
          onClick={() => setOnlyInPerson((v) => !v)}
        >
          <MapPin /> Presenciais ({inPersonCount})
        </Button>
        {canceledCount > 0 && tab === "fazer" ? (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => setShowCanceled((v) => !v)}
          >
            {showCanceled ? "Ocultar canceladas" : `Mostrar canceladas (${canceledCount})`}
          </Button>
        ) : null}
      </div>

      <div className="mb-4 inline-flex rounded-lg border bg-card p-1" role="tablist">
        {(
          [
            ["fazer", `A realizar (${todo.length})`],
            ["concluidos", `Check-ins concluídos (${completed.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm font-semibold transition-colors",
              tab === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {key === "concluidos" ? <CheckCheck className="size-4" /> : null}
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <Empty text="Carregando…" />
      ) : visible.length === 0 ? (
        <Empty
          text={
            tab === "concluidos"
              ? "Nenhum check-in concluído neste dia."
              : active.length > 0
                ? "Todos os check-ins deste dia foram concluídos."
                : "Nenhum check-in neste dia."
          }
        />
      ) : (
        <div className="space-y-2">
          {visible.map((c) => (
            <div
              key={c.id}
              className={cn(
                "flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4",
                c.status === "realizado" && "border-status-done/40",
              )}
            >
              <div className="w-14 font-display text-xl font-bold text-primary">
                {format(new Date(c.checkin_at), "HH:mm")}
              </div>
              <div className="min-w-[220px] flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold">{c.guest_name}</span>
                  {c.in_person ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
                        c.assigned_to && c.assigned_to === me?.id
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary/15 text-primary",
                      )}
                    >
                      <MapPin className="size-3" /> Presencial ·{" "}
                      {c.assigned_to ? (c.assigned_to === me?.id ? "Você" : nameOf(team, c.assigned_to)) : "sem responsável"}
                    </span>
                  ) : null}
                  {c.source === "guesty" && isSameDayBooking(c.booked_at, c.checkin_at) ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-priority-urgent/15 px-2 py-0.5 text-xs font-semibold text-priority-urgent">
                      <BellRing className="size-3" /> Reserva feita hoje
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {c.property ? (
                    <span className="inline-flex items-center gap-1">
                      <Home className="size-3.5" /> {c.property}
                    </span>
                  ) : null}
                  {c.guests_count ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" /> {c.guests_count}
                    </span>
                  ) : null}
                  <span>
                    {c.source === "guesty"
                      ? `Guesty${c.channel ? ` · ${c.channel}` : ""}${c.confirmation_code ? ` · ${c.confirmation_code}` : ""}`
                      : "Manual"}
                  </span>
                </div>
                <GuestPhone phone={c.guest_phone} className="mt-1 text-xs" />
                {c.notes ? <p className="mt-1 text-xs text-muted-foreground">{c.notes}</p> : null}
                {c.in_person ? (
                  <InPersonDetails
                    checkin={c}
                    onArrival={(t) => patch.mutate({ id: c.id, guest_arrival_time: t })}
                  />
                ) : null}
              </div>
              {manager ? (
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold">
                    <Switch
                      checked={c.in_person}
                      onCheckedChange={(v) =>
                        assign.mutate({ id: c.id, in_person: v, assigned_to: c.assigned_to })
                      }
                      aria-label="Check-in presencial"
                    />
                    Presencial
                  </label>
                  {c.in_person ? (
                    <AssigneeSelect
                      team={team}
                      value={c.assigned_to ?? "none"}
                      onChange={(v) =>
                        assign.mutate({ id: c.id, in_person: true, assigned_to: v === "none" ? null : v })
                      }
                    />
                  ) : null}
                </div>
              ) : null}
              <Select value={c.status} onValueChange={(v) => setStatus.mutate({ id: c.id, status: v as CheckinStatus })}>
                <SelectTrigger className={cn("w-[160px] font-semibold", tone[c.status])}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(CHECKIN_STATUS_LABEL) as CheckinStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {CHECKIN_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() => patch.mutate({ id: c.id, docs_requested: !c.docs_requested })}
                aria-pressed={c.docs_requested}
                title={
                  c.docs_requested
                    ? `Solicitado por ${nameOf(team, c.docs_requested_by)}${c.docs_requested_at ? ` em ${format(new Date(c.docs_requested_at), "dd/MM HH:mm")}` : ""} — clique para desfazer`
                    : "Clique quando pedir os documentos ao hóspede"
                }
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors",
                  c.docs_requested
                    ? "bg-status-done/15 text-status-done hover:bg-status-done/25"
                    : "bg-priority-urgent/15 text-priority-urgent hover:bg-priority-urgent/25",
                )}
              >
                <FileQuestion className="size-4" />
                {c.docs_requested
                  ? `Documentos solicitados${c.docs_requested_at ? ` · ${format(new Date(c.docs_requested_at), "dd/MM HH:mm")}` : ""}`
                  : "Documentos NÃO solicitados"}
              </button>
              <button
                type="button"
                onClick={() => patch.mutate({ id: c.id, docs_sent: !c.docs_sent })}
                aria-pressed={c.docs_sent}
                title={
                  c.docs_sent
                    ? `Confirmado por ${nameOf(team, c.docs_checked_by)}${c.docs_sent_at ? ` em ${format(new Date(c.docs_sent_at), "dd/MM HH:mm")}` : ""} — clique para desfazer`
                    : "Clique quando o hóspede enviar os documentos"
                }
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors",
                  c.docs_sent
                    ? "bg-status-done/15 text-status-done hover:bg-status-done/25"
                    : "bg-priority-urgent/15 text-priority-urgent hover:bg-priority-urgent/25",
                )}
              >
                {c.docs_sent ? <FileCheck2 className="size-4" /> : <FileX2 className="size-4" />}
                {c.docs_sent
                  ? `Documentos enviados${c.docs_sent_at ? ` · ${format(new Date(c.docs_sent_at), "dd/MM HH:mm")}` : ""}`
                  : "Documentos NÃO enviados"}
              </button>
              <button
                type="button"
                onClick={() => patch.mutate({ id: c.id, cleaning_done: !c.cleaning_done })}
                aria-pressed={c.cleaning_done}
                title={
                  c.cleaning_done
                    ? `Confirmado por ${nameOf(team, c.cleaning_checked_by)}${c.cleaning_done_at ? ` em ${format(new Date(c.cleaning_done_at), "dd/MM HH:mm")}` : ""} — clique para desfazer`
                    : "Clique quando a limpeza do apartamento estiver feita"
                }
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors",
                  c.cleaning_done
                    ? "bg-status-done/15 text-status-done hover:bg-status-done/25"
                    : "bg-priority-urgent/15 text-priority-urgent hover:bg-priority-urgent/25",
                )}
              >
                <Sparkles className="size-4" />
                {c.cleaning_done
                  ? `Limpeza realizada${c.cleaning_done_at ? ` · ${format(new Date(c.cleaning_done_at), "dd/MM HH:mm")}` : ""}`
                  : "Limpeza NÃO realizada"}
              </button>
              <CodeSteps
                checkin={c}
                team={team}
                onSent={(v) => patch.mutate({ id: c.id, code_sent: v })}
                onReceived={(v) => patch.mutate({ id: c.id, code_received: v })}
              />
              <Button asChild variant="soft" size="sm">
                <Link
                  to="/operacao/demandas/nova"
                  search={{ categoria: "atendimento", hospede: c.guest_name, imovel: c.property, reserva: c.id }}
                >
                  Abrir demanda
                </Link>
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo check-in</DialogTitle>
          </DialogHeader>
          <form id="checkin-form" onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="guest_name">Hóspede</Label>
              <Input id="guest_name" name="guest_name" required />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="property">Imóvel</Label>
              <Input id="property" name="property" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date">Data</Label>
              <Input id="date" name="date" type="date" defaultValue={format(day, "yyyy-MM-dd")} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="time">Horário</Label>
              <Input id="time" name="time" type="time" defaultValue="15:00" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="guests_count">Hóspedes</Label>
              <Input id="guests_count" name="guests_count" type="number" min={1} max={50} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Observações</Label>
              <AiTextField
                field="note"
                id="notes"
                name="notes"
                rows={2}
                maxLength={2000}
                context={() => {
                  const f = document.getElementById("checkin-form");
                  const fd = f instanceof HTMLFormElement ? new FormData(f) : null;
                  const get = (k: string) => String(fd?.get(k) ?? "");
                  return aiContext([
                    ["Registro", "Observação de um check-in de hóspede"],
                    ["Hóspede", get("guest_name")],
                    ["Imóvel", get("property")],
                    ["Data", get("date")],
                    ["Horário", get("time")],
                    ["Quantidade de hóspedes", get("guests_count")],
                  ]);
                }}
              />
            </div>
            {manager ? (
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Switch checked={newInPerson} onCheckedChange={setNewInPerson} />
                  Check-in presencial
                </label>
                {newInPerson ? (
                  <AssigneeSelect team={team} value={newAssignee} onChange={setNewAssignee} />
                ) : null}
              </div>
            ) : null}
          </form>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form="checkin-form" variant="brand" disabled={add.isPending}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AssigneeSelect({
  team,
  value,
  onChange,
}: {
  team: TeamMember[];
  value: string;
  onChange: (v: string) => void;
}) {
  const staff = team.filter((t) => t.role);
  const { data: todayShifts = [] } = useTodayShifts();
  const hoursOf = (p: TeamMember) => {
    const fixed = p.work_start != null ? workHoursLabel(p.work_start, p.work_end) : null;
    if (!isFrontline(p.role)) return fixed;
    const period = todayShifts.find((s) => s.user_id === p.id)?.period;
    return [period ? `hoje ${workPeriodLabel(period)}` : "turno de hoje não informado", fixed]
      .filter(Boolean)
      .join(" · ");
  };
  const groups = [
    ...TEAM_ORDER.map((k) => ({
      label: `Equipe ${TEAM_LABEL[k]}`,
      people: staff.filter((t) => isFrontline(t.role) && t.team === k),
    })),
    { label: "Operadores sem equipe", people: staff.filter((t) => isFrontline(t.role) && !t.team) },
    {
      label: "Master e Supervisoras",
      people: staff.filter((t) => t.role === "master" || t.role === "supervisor"),
    },
  ].filter((g) => g.people.length > 0);

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-[190px]" aria-label="Quem fará o check-in">
        <SelectValue placeholder="Quem fará?" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Sem responsável</SelectItem>
        {groups.map((g) => (
          <SelectGroup key={g.label}>
            <SelectLabel>{g.label}</SelectLabel>
            {g.people.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.full_name || p.email}
                {p.role !== "operador" ? ` (${ROLE_LABEL[p.role!]})` : ""}
                {hoursOf(p) ? ` · ${hoursOf(p)}` : ""}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

/** In-person check-in: the guest-informed arrival time (the door code has its own buttons). */
function InPersonDetails({
  checkin: c,
  onArrival,
}: {
  checkin: Checkin;
  onArrival: (t: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(c.guest_arrival_time ?? "");

  function save() {
    const t = value.trim();
    if (t && !isValidArrivalTime(t)) {
      toast.error("Informe o horário no formato 14:30");
      return;
    }
    onArrival(t || null);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          type="time"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-8 w-[120px]"
          aria-label="Horário informado pelo hóspede"
          autoFocus
        />
        <Button size="sm" variant="brand" onClick={save}>
          Salvar
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
          Cancelar
        </Button>
      </div>
    );
  }

  if (c.guest_arrival_time) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-status-done/15 px-2.5 py-1 font-semibold text-status-done">
          <Clock className="size-4" /> Hóspede informou chegada às {c.guest_arrival_time}
        </span>
        <Button size="sm" variant="ghost" onClick={() => { setValue(c.guest_arrival_time ?? ""); setEditing(true); }}>
          Alterar
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-xs text-muted-foreground">Hóspede não informou o horário ·</span>
      <Button size="sm" variant="ghost" onClick={() => { setValue(""); setEditing(true); }}>
        <Clock /> Informar horário
      </Button>
    </div>
  );
}

/** Door code (senha): sent only after the documents, then confirmed as received by the guest. */
function CodeSteps({
  checkin: c,
  team,
  onSent,
  onReceived,
}: {
  checkin: Checkin;
  team: TeamMember[] | undefined;
  onSent: (v: boolean) => void;
  onReceived: (v: boolean) => void;
}) {
  const step = codeStep(c);
  const at = (iso: string | null) => (iso ? ` · ${format(new Date(iso), "dd/MM HH:mm")}` : "");
  const pill = "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold transition-colors";

  if (step === "aguardando_documentos") {
    return (
      <span
        className={cn(pill, "cursor-default bg-muted text-muted-foreground")}
        title="A senha é enviada depois que o hóspede manda os documentos"
      >
        <KeyRound className="size-4" /> Senha: aguardando documentos
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onSent(!c.code_sent)}
        aria-pressed={c.code_sent}
        title={
          c.code_sent
            ? `Enviada por ${nameOf(team, c.code_sent_by)}${at(c.code_sent_at)} — clique para desfazer`
            : "Clique quando enviar a senha ao hóspede"
        }
        className={cn(
          pill,
          c.code_sent
            ? "bg-status-done/15 text-status-done hover:bg-status-done/25"
            : "bg-priority-urgent/15 text-priority-urgent hover:bg-priority-urgent/25",
        )}
      >
        <KeyRound className="size-4" />
        {c.code_sent ? `Senha enviada${at(c.code_sent_at)}` : "Senha NÃO enviada"}
      </button>
      {c.code_sent ? (
        <button
          type="button"
          onClick={() => onReceived(!c.code_received)}
          aria-pressed={c.code_received}
          title={
            c.code_received
              ? `Confirmado por ${nameOf(team, c.code_received_by)}${at(c.code_received_at)} — clique para desfazer`
              : "Clique quando o hóspede confirmar que recebeu a senha"
          }
          className={cn(
            pill,
            c.code_received
              ? "bg-status-done/15 text-status-done hover:bg-status-done/25"
              : "bg-status-pending/15 text-status-pending hover:bg-status-pending/25",
          )}
        >
          {c.code_received ? <CheckCheck className="size-4" /> : <Hourglass className="size-4" />}
          {c.code_received ? `Hóspede recebeu a senha${at(c.code_received_at)}` : "Hóspede ainda NÃO confirmou"}
        </button>
      ) : null}
    </div>
  );
}
