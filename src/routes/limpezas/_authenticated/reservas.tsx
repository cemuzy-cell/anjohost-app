import { locale } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/modules/limpezas/components/ui/dialog";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { fmtDate, isoDate, useApartments, useMe } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/reservas")({
  head: () => ({
    meta: [
      { title: "Reservas e solicitação de faxina — Anjo Host" },
      { name: "description", content: "Calendário de reservas vindo do PMS e pedidos de faxina." },
      { property: "og:title", content: "Reservas e solicitação de faxina — Anjo Host" },
      { property: "og:description", content: "Calendário de reservas vindo do PMS e pedidos de faxina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reservations,
});

const DAYS = 14;

function Reservations() {
  const { data: me } = useMe();
  const canRequest = me?.role !== "operator";
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => new Date(start.getTime() + i * 86400000)), [start]);
  const from = isoDate(days[0]!);
  const to = isoDate(days[DAYS - 1]!);
  const { data: apts = [] } = useApartments();
  const [req, setReq] = useState<{ apt: string; date: string } | null>(null);

  const { data: reservations = [] } = useQuery({
    queryKey: ["reservations", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from("reservations").select("*")
        .lte("check_in", to).gte("check_out", from).order("check_in");
      if (error) throw error;
      return data;
    },
  });
  const { data: cleanings = [] } = useQuery({
    queryKey: ["cleanings", "res", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from("cleanings").select("id, apartment_id, scheduled_date, status, cleaning_type")
        .gte("scheduled_date", from).lte("scheduled_date", to).neq("status", "cancelada");
      if (error) throw error;
      return data;
    },
  });
  const today = isoDate(new Date());

  return (
    <>
      <PageHeader eyebrow={`${fmtDate(from)} – ${fmtDate(to)}`} title="Reservas">
        <div className="flex items-center rounded-full border bg-card p-1">
          <button className="rounded-full p-1.5 hover:bg-accent" aria-label="Anterior" onClick={() => setStart(new Date(start.getTime() - 7 * 86400000))}><ChevronLeft className="size-4" /></button>
          <button className="px-3 text-sm font-medium" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setStart(d); }}>Hoje</button>
          <button className="rounded-full p-1.5 hover:bg-accent" aria-label="Próximo" onClick={() => setStart(new Date(start.getTime() + 7 * 86400000))}><ChevronRight className="size-4" /></button>
        </div>
        {canRequest && <Button className="rounded-full" onClick={() => setReq({ apt: apts[0]?.id ?? "", date: today })}><Sparkles className="size-4" /> Solicitar faxina</Button>}
      </PageHeader>
      <p className="mb-4 text-sm text-muted-foreground">Faixas vermelhas são hóspedes; clique em um dia vazio para pedir uma faxina naquele apartamento.</p>

      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[1000px] table-fixed text-xs">
          <thead>
            <tr className="border-b">
              <th className="w-48 p-2 text-left text-[11px] uppercase tracking-wide text-muted-foreground">Apartamento</th>
              {days.map((d) => {
                const iso = isoDate(d);
                return (
                  <th key={iso} className={`p-1 text-center font-semibold ${iso === today ? "text-primary" : "text-muted-foreground"}`}>
                    <div className="text-[10px] uppercase">{d.toLocaleDateString(locale(), { weekday: "short" }).slice(0, 3)}</div>
                    <div className="font-display text-base">{d.getDate()}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {apts.length === 0 && <tr><td colSpan={DAYS + 1} className="p-4 text-sm text-muted-foreground">Nenhum apartamento. Importe do PMS em Integrações.</td></tr>}
            {apts.map((a) => (
              <tr key={a.id}>
                <td className="truncate p-2 text-sm font-semibold">{a.name}</td>
                {days.map((d) => {
                  const iso = isoDate(d);
                  const r = reservations.find((x) => x.apartment_id === a.id && x.check_in <= iso && x.check_out > iso);
                  const cl = cleanings.filter((c) => c.apartment_id === a.id && c.scheduled_date === iso);
                  return (
                    <td key={iso} className="h-14 border-l p-0.5 align-top">
                      {r ? (
                        <div title={`${r.guest_name ?? "Hóspede"} · ${fmtDate(r.check_in)} → ${fmtDate(r.check_out)}`}
                          className={`h-6 truncate bg-primary px-1 text-[10px] font-semibold leading-6 text-primary-foreground ${r.check_in === iso ? "rounded-l-full pl-2" : ""}`}>
                          {r.check_in === iso || iso === from ? (
                            <span className="inline-flex items-center gap-1">{r.guest_name ?? "Reserva"}{r.guests ? <><Users className="size-3" />{r.guests}</> : null}</span>
                          ) : "\u00a0"}
                        </div>
                      ) : (
                        <Button variant="ghost" className="h-6 w-full" disabled={!canRequest} aria-label="Solicitar faxina" onClick={() => setReq({ apt: a.id, date: iso })} />
                      )}
                      {cl.map((c) => (
                        <Link key={c.id} to="/limpezas/limpeza/$id" params={{ id: c.id }} className="mt-0.5 block truncate"><StatusBadge status={c.status} /></Link>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {req && <RequestDialog initial={req} onClose={() => setReq(null)} />}
    </>
  );
}

function RequestDialog({ initial, onClose }: { initial: { apt: string; date: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: apts = [] } = useApartments();
  const { data: types = [] } = useQuery({
    queryKey: ["cleaning_types"],
    queryFn: async () => (await supabase.rpc("cleaning_types")).data ?? [],
  });
  const [f, setF] = useState({ apt: initial.apt, date: initial.date, time: "11:00", type: "", notes: "" });
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("request_cleaning", {
        _apt: f.apt, _date: f.date, _time: f.time || "11:00", _type: f.type || (types[0] as string) || "Faxina completa", _notes: f.notes,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Faxina solicitada! A Anjo Host vai confirmar.");
      qc.invalidateQueries({ queryKey: ["cleanings"] });
      onClose();
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const sel = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Solicitar faxina</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!f.apt) { toast.error("Escolha o apartamento"); return; } m.mutate(); }}>
          <div className="space-y-1.5">
            <Label>Apartamento</Label>
            <select className={sel} value={f.apt} onChange={(e) => setF({ ...f, apt: e.target.value })}>
              <option value="">Selecione…</option>
              {apts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Data</Label><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Horário</Label><Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>Tipo de limpeza</Label>
            <select className={sel} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {(types as string[]).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1.5"><Label>Observações</Label><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Ex.: hóspede chega às 15h" /></div>
          <Button type="submit" className="w-full rounded-full" disabled={m.isPending}>Enviar solicitação</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
