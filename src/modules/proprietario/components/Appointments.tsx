import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarClock, MapPin, Phone, Trash2 } from "lucide-react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { Textarea } from "@/modules/proprietario/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/proprietario/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/modules/proprietario/components/ui/dialog";
import { toast } from "sonner";
import { SERVICES, SERVICE_KEYS, dayKey, fmtDay, fmtTime, parseTimes, slotStartISO, type Service } from "@/modules/proprietario/lib/appointments";
import { bookAppointment, cancelAppointment } from "@/modules/proprietario/lib/appointments.functions";

type Slot = {
  id: string; service: string; starts_at: string; duration_min: number; note: string | null;
  booked_by: string | null; booked_property_id: string | null; booked_subject: string | null; booked_at: string | null;
};
const svc = (s: string) => SERVICES[s as Service] ?? { label: s, short: s, kind: "call" as const };

/* ---------------- Visão do proprietário ---------------- */

export function OwnerAppointments({ propertyId, userId }: { propertyId: string; userId: string | null }) {
  const qc = useQueryClient();
  const [service, setService] = useState<Service>("copacabana");
  const [pick, setPick] = useState<Slot | null>(null);
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["appointments-owner", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("appointment_slots").select("*")
        .gte("starts_at", new Date().toISOString()).order("starts_at").limit(500);
      if (error) throw error;
      return (data ?? []) as Slot[];
    },
  });
  const free = (q.data ?? []).filter((s) => !s.booked_by && s.service === service);
  const mine = (q.data ?? []).filter((s) => s.booked_by && s.booked_by === userId);
  const byDay = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of free) m.set(dayKey(s.starts_at), [...(m.get(dayKey(s.starts_at)) ?? []), s]);
    return [...m.values()].slice(0, 10);
  }, [free]);

  async function book() {
    if (!pick) return;
    setBusy(true);
    try {
      await bookAppointment({ data: { slotId: pick.id, propertyId: propertyId || null, subject } });
    } catch (e) {
      setBusy(false);
      toast.error(e instanceof Error ? e.message : "Não foi possível agendar");
      qc.invalidateQueries({ queryKey: ["appointments-owner"] });
      return;
    }
    setBusy(false);
    toast.success("Atendimento agendado");
    setPick(null); setSubject("");
    qc.invalidateQueries({ queryKey: ["appointments-owner"] });
  }
  async function cancel(id: string) {
    if (!confirm("Cancelar este agendamento?")) return;
    try {
      await cancelAppointment({ data: { slotId: id } });
    } catch (e) {
      return void toast.error(e instanceof Error ? e.message : "Não foi possível cancelar");
    }
    toast.success("Agendamento cancelado");
    qc.invalidateQueries({ queryKey: ["appointments-owner"] });
  }

  return (
    <section className="rounded-xl border bg-card p-5">
      <h3 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-5 w-5 text-primary" /> Agende seu atendimento</h3>
      <div className="mt-3 space-y-2 rounded-lg bg-muted/60 p-3 text-sm">
        <p>A loja de <b>Copacabana</b> não mantém mais atendimento direto ao proprietário sem hora marcada. Para ser atendido lá, ou para falar por call com a nossa equipe, escolha um horário abaixo.</p>
        <p className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>Atendimento <b>sem agendamento</b>: loja do <b>Centro</b>, de segunda a sexta, das 08h às 17h, e sábado, das 08h às 12h.</span></p>
        <p className="flex gap-2">
          <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            <b>Urgências fora do horário de atendimento</b> (canal do proprietário):{" "}
            <a href="https://wa.me/5511928106782" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">+55 21 99005-1413</a>.
            {" "}Use este número apenas para urgências de <b>acesso ao apartamento</b> e <b>manutenção</b>. Ele é atendido pela equipe de atendimento ao hóspede, que <b>não tem acesso a questões financeiras</b> — repasses, valores e relatórios devem ser tratados no horário de atendimento ou com agendamento.
          </span>
        </p>
      </div>

      {mine.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Seus agendamentos</p>
          {mine.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 border-b py-2 text-sm">
              <div>
                <p className="font-medium">{svc(s.service).label}</p>
                <p className="text-muted-foreground">{fmtDay(s.starts_at)} às {fmtTime(s.starts_at)}{s.note ? ` · ${s.note}` : ""}</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => cancel(s.id)}>Cancelar</Button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        {SERVICE_KEYS.map((k) => (
          <Button key={k} type="button" size="sm" variant={service === k ? "default" : "outline"} onClick={() => setService(k)} className="justify-start">
            {SERVICES[k].kind === "presencial" ? <MapPin className="h-4 w-4" /> : <Phone className="h-4 w-4" />}{SERVICES[k].short}
          </Button>
        ))}
      </div>

      <div className="mt-3 space-y-3">
        {q.isLoading && <p className="text-sm text-muted-foreground">Carregando horários…</p>}
        {!q.isLoading && byDay.length === 0 && <p className="text-sm text-muted-foreground">Nenhum horário disponível para {svc(service).short} no momento. Tente outra opção ou volte mais tarde.</p>}
        {byDay.map((slots) => (
          <div key={slots[0]!.id}>
            <p className="mb-1 text-xs font-semibold capitalize text-muted-foreground">{fmtDay(slots[0]!.starts_at)}</p>
            <div className="flex flex-wrap gap-1.5">
              {slots.map((s) => (
                <Button key={s.id} size="sm" variant="outline" onClick={() => setPick(s)}>{fmtTime(s.starts_at)}</Button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!pick} onOpenChange={(o) => !o && setPick(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirmar agendamento</DialogTitle></DialogHeader>
          {pick && (
            <div className="space-y-3 text-sm">
              <p><b>{svc(pick.service).label}</b><br />{fmtDay(pick.starts_at)} às {fmtTime(pick.starts_at)} ({pick.duration_min} min)</p>
              {pick.note && <p className="text-muted-foreground">{pick.note}</p>}
              <div className="space-y-1">
                <Label className="text-xs">Assunto (opcional)</Label>
                <Textarea value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={500} placeholder="Ex.: dúvida sobre o repasse de outubro" />
              </div>
              <Button className="w-full" disabled={busy} onClick={book}>{busy ? "Agendando…" : "Confirmar"}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/* ---------------- Hub Master ---------------- */

export function MasterAppointments() {
  const qc = useQueryClient();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [f, setF] = useState({ service: "copacabana" as Service, date: today, times: "", duration: "30", note: "" });
  const [filter, setFilter] = useState<"all" | Service>("all");
  const [saving, setSaving] = useState(false);

  const q = useQuery({
    queryKey: ["appointments-master"],
    queryFn: async () => {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const [s, p, pr] = await Promise.all([
        supabase.from("appointment_slots").select("*").gte("starts_at", since).order("starts_at").limit(1000),
        supabase.from("properties").select("id,name"),
        supabase.from("profiles").select("id,full_name,email"),
      ]);
      if (s.error) throw s.error;
      return { slots: (s.data ?? []) as Slot[], props: p.data ?? [], people: pr.data ?? [] };
    },
  });

  const times = parseTimes(f.times);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!times.length) return void toast.error("Informe ao menos um horário, ex.: 09:00, 10:00");
    setSaving(true);
    const rows = times.map((t) => ({ service: f.service, starts_at: slotStartISO(f.date, t), duration_min: Number(f.duration) || 30, note: f.note.trim() || null }));
    const { error } = await supabase.from("appointment_slots").upsert(rows, { onConflict: "service,starts_at", ignoreDuplicates: true });
    setSaving(false);
    if (error) return void toast.error(error.message);
    toast.success(`${rows.length} horário(s) liberado(s)`);
    setF({ ...f, times: "" });
    qc.invalidateQueries({ queryKey: ["appointments-master"] });
  }
  async function del(s: Slot) {
    if (!confirm(s.booked_by ? "Este horário já está agendado por um proprietário. Excluir mesmo assim?" : "Excluir este horário?")) return;
    const { error } = await supabase.from("appointment_slots").delete().eq("id", s.id);
    if (error) return void toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["appointments-master"] });
  }

  const list = (q.data?.slots ?? []).filter((s) => filter === "all" || s.service === filter);
  const person = (id: string | null) => q.data?.people.find((p) => p.id === id);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form onSubmit={add} className="space-y-3 rounded-xl border bg-card p-5">
        <h3 className="font-semibold">Liberar horários</h3>
        <p className="text-xs text-muted-foreground">Os horários aparecem no painel de todos os proprietários, no cartão “Agende seu atendimento”. Horário de Brasília.</p>
        <div className="space-y-1"><Label className="text-xs">Atendimento</Label>
          <Select value={f.service} onValueChange={(v) => setF({ ...f, service: v as Service })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{SERVICE_KEYS.map((k) => <SelectItem key={k} value={k}>{SERVICES[k].label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1"><Label className="text-xs">Dia</Label><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></div>
        <div className="space-y-1"><Label className="text-xs">Horários (vários separados por vírgula)</Label>
          <Input value={f.times} onChange={(e) => setF({ ...f, times: e.target.value })} placeholder="09:00, 10:00, 14:30" />
          {times.length > 0 && <p className="text-xs text-muted-foreground">Serão liberados: {times.join(" · ")}</p>}
        </div>
        <div className="space-y-1"><Label className="text-xs">Duração (min)</Label><Input type="number" min={10} step={5} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></div>
        <div className="space-y-1"><Label className="text-xs">Observação para o proprietário (opcional)</Label>
          <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={SERVICES[f.service].kind === "call" ? "Ex.: link do Google Meet" : "Ex.: Av. Nossa Senhora de Copacabana…"} />
        </div>
        <Button type="submit" disabled={saving}>{saving ? "Salvando…" : "Liberar horários"}</Button>
      </form>

      <div className="rounded-xl border bg-card p-5 lg:col-span-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Agenda</h3>
          <Select value={filter} onValueChange={(v) => setFilter(v as "all" | Service)}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os atendimentos</SelectItem>
              {SERVICE_KEYS.map((k) => <SelectItem key={k} value={k}>{SERVICES[k].label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {q.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {!q.isLoading && list.length === 0 && <p className="text-sm text-muted-foreground">Nenhum horário liberado.</p>}
        <div className="divide-y text-sm">
          {list.map((s) => {
            const who = person(s.booked_by);
            const past = new Date(s.starts_at) < new Date();
            return (
              <div key={s.id} className={`flex items-start justify-between gap-3 py-2 ${past ? "opacity-60" : ""}`}>
                <div>
                  <p><span className="font-medium capitalize">{fmtDay(s.starts_at)} {fmtTime(s.starts_at)}</span> · {svc(s.service).short} <span className="text-muted-foreground">({s.duration_min} min)</span></p>
                  {s.booked_by ? (
                    <p className="text-primary">
                      Agendado por {who?.full_name || who?.email || "proprietário"}{who?.email && who.full_name ? ` (${who.email})` : ""}
                      {s.booked_property_id && ` · ${q.data?.props.find((p) => p.id === s.booked_property_id)?.name ?? ""}`}
                      {s.booked_subject && <span className="block text-muted-foreground">Assunto: {s.booked_subject}</span>}
                    </p>
                  ) : <p className="text-muted-foreground">{past ? "Não agendado" : "Livre"}{s.note ? ` · ${s.note}` : ""}</p>}
                </div>
                <Button size="icon" variant="ghost" onClick={() => del(s)} aria-label="Excluir horário"><Trash2 className="h-4 w-4" /></Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
