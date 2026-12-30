import { locale } from "@/lib/i18n";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarClock, MapPin, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/limpezas/components/ui/dialog";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { fmtDate, useApartments, useMe } from "@/modules/limpezas/lib/app";
import { PRIORITY, PriorityBadge, TICKET_STATUS, useTechnicians } from "@/modules/limpezas/lib/tickets";

export const Route = createFileRoute("/limpezas/_authenticated/chamados/")({
  head: () => ({
    meta: [
      { title: "Chamados de manutenção — Anjo Host" },
      { name: "description", content: "Abra, distribua e acompanhe chamados de manutenção dos apartamentos." },
      { property: "og:title", content: "Chamados de manutenção — Anjo Host" },
      { property: "og:description", content: "Abra, distribua e acompanhe chamados de manutenção dos apartamentos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Chamados,
});

function Chamados() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const isSup = me?.role === "supervisor";
  const isTech = me?.role === "maintenance";
  const canOpen = isSup || me?.role === "client";
  const techs = useTechnicians(isSup);
  const [tab, setTab] = useState("aberto");

  const { data: tickets = [] } = useQuery({
    queryKey: ["tickets"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_tickets")
        .select("*, apartments(name, neighborhood, address)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const assign = useMutation({
    mutationFn: async ({ id, to }: { id: string; to: string | null }) => {
      const { error } = await supabase.from("maintenance_tickets").update({ assigned_to: to, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tickets"] }); toast.success("Prestador definido"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const list = tickets.filter((t) => t.status === tab);

  return (
    <>
      <PageHeader eyebrow="Manutenção e serviços" title={isTech ? "Meus chamados" : "Chamados"}>
        {canOpen && <NewTicket isSup={isSup} techs={techs} />}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-1 rounded-full border bg-card p-1 text-sm w-fit">
        {TICKET_STATUS.map((s) => {
          const n = tickets.filter((t) => t.status === s.k).length;
          return (
            <button key={s.k} onClick={() => setTab(s.k)} className={`rounded-full px-3 py-1 font-medium ${tab === s.k ? "bg-primary text-primary-foreground" : ""}`}>
              {s.l} ({n})
            </button>
          );
        })}
      </div>
      {list.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          {isTech && tab === "aberto" ? "Nenhum chamado novo para você no momento." : "Nenhum chamado aqui."}
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <li key={t.id} className="panel flex flex-col p-4">
              <Link to="/limpezas/chamados/$id" params={{ id: t.id }} className="block flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-lg font-bold leading-tight">{t.title}</div>
                  <PriorityBadge priority={t.priority} />
                </div>
                <div className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="size-3.5" /> {t.apartments?.name ?? "—"}{t.apartments?.neighborhood ? ` · ${t.apartments.neighborhood}` : ""}
                </div>
                {t.description && <p className="mt-2 line-clamp-2 text-sm">{t.description}</p>}
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>Aberto em {new Date(t.created_at).toLocaleDateString(locale())}</span>
                  {t.due_date && <span className="inline-flex items-center gap-1"><CalendarClock className="size-3.5" />Prazo {fmtDate(t.due_date)}</span>}
                </div>
              </Link>
              {isSup && t.status !== "concluido" && t.status !== "cancelado" && (
                <div className="mt-3"><SelectSalvar
                  className="h-9 rounded-md border border-input bg-card px-2 text-sm"
                  valor={t.assigned_to ?? ""}
                  avisar={false} onSalvar={(v) => assign.mutateAsync({ id: t.id, to: v || null })}
                >
                  <option value="">Sem prestador — escolher…</option>
                  {techs.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </SelectSalvar></div>
              )}
              {isSup && (t.status === "concluido" || t.status === "cancelado") && t.assigned_to && (
                <div className="mt-3 text-xs text-muted-foreground">Prestador: {techs.find((p) => p.id === t.assigned_to)?.full_name ?? "—"}</div>
              )}
            </li>
          ))}
        </ul>
      )}
      {isSup && techs.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Ainda não há prestadores aprovados (manutenção, lavanderia, chaveiro…). Eles aparecem aqui depois de aprovados em Equipe → Cadastros de profissionais.
        </p>
      )}
    </>
  );
}

function NewTicket({ isSup, techs }: { isSup: boolean; techs: { id: string; full_name: string | null; label: string }[] }) {
  const qc = useQueryClient();
  const { data: apts = [] } = useApartments();
  const [open, setOpen] = useState(false);
  const empty = { apartment_id: "", title: "", description: "", priority: "media", due_date: "", assigned_to: "" };
  const [f, setF] = useState(empty);
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("maintenance_tickets").insert({
        apartment_id: f.apartment_id,
        title: f.title.trim(),
        description: f.description.trim() || null,
        priority: f.priority,
        due_date: f.due_date || null,
        assigned_to: isSup && f.assigned_to ? f.assigned_to : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Chamado aberto");
      setF(empty);
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const sel = "h-9 w-full rounded-md border border-input bg-card px-2 text-sm";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full"><Plus className="size-4" /> Abrir chamado</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo chamado</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!f.apartment_id) { toast.error("Escolha o apartamento."); return; } m.mutate(); }}>
          <div className="space-y-1.5">
            <Label>Apartamento</Label>
            <select className={sel} value={f.apartment_id} onChange={(e) => setF({ ...f, apartment_id: e.target.value })}>
              <option value="">Selecione…</option>
              {apts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>O que precisa ser feito</Label>
            <Input required maxLength={140} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ex.: Chuveiro sem água quente, trocar fechadura, buscar enxoval" />
          </div>
          <div className="space-y-1.5">
            <Label>Detalhes</Label>
            <Textarea rows={3} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Prioridade</Label>
              <select className={sel} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
                {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Prazo</Label>
              <Input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
            </div>
          </div>
          {isSup && (
            <div className="space-y-1.5">
              <Label>Prestador</Label>
              <select className={sel} value={f.assigned_to} onChange={(e) => setF({ ...f, assigned_to: e.target.value })}>
                <option value="">Definir depois</option>
                {techs.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
          )}
          <Button type="submit" className="w-full rounded-full" disabled={m.isPending}>{m.isPending ? "Abrindo…" : "Abrir chamado"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
