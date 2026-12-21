import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Label } from "@/modules/comissoes/components/ui/label";
import { brl, useMe } from "@/modules/comissoes/lib/me";

export const Route = createFileRoute("/comissoes/_authenticated/campanhas")({
  head: () => ({ meta: [{ title: "Campanhas — Anjo Host Commission" }] }),
  component: Campanhas,
});

const empty = { name: "", description: "", goal: "", target: "", bonus_value: "", start_date: new Date().toISOString().slice(0, 10), end_date: "" };
const fmt = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString(locale()) : "sem data final");

function Campanhas() {
  const { data: me } = useMe();
  const isMaster = me?.role === "master";
  const canEdit = isMaster || me?.role === "supervisor";
  const qc = useQueryClient();
  const [f, setF] = useState(empty);
  const list = useQuery({
    queryKey: ["campaigns"],
    queryFn: async () => (await supabase.from("campaigns").select("*").order("start_date", { ascending: false })).data ?? [],
  });
  const done = () => qc.invalidateQueries({ queryKey: ["campaigns"] });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("campaigns").insert({
        name: f.name, description: f.description || null, goal: f.goal || null,
        bonus_value: Number(f.bonus_value || 0), target: f.target ? Number(f.target) : null, start_date: f.start_date, end_date: f.end_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Campanha criada"); setF(empty); done(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("campaigns").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("campaigns").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Campanhas de bonificação</h1>
        <p className="text-muted-foreground">{canEdit ? "Cadastre campanhas e atualize o andamento para a equipe acompanhar." : "Acompanhe as campanhas ativas e o andamento da equipe."}</p>
      </div>

      {canEdit && (
        <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="grid gap-4 rounded-2xl border bg-card p-6 md:grid-cols-6">
          <div className="space-y-2 md:col-span-3"><Label>Nome</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-2"><Label>Meta</Label><Input placeholder="Ex.: 10 reservas diretas no mês" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-1"><Label>Alvo (nº)</Label><Input type="number" min="0" step="0.01" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-2"><Label>Bônus (R$)</Label><Input type="number" step="0.01" min="0" value={f.bonus_value} onChange={(e) => setF({ ...f, bonus_value: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-2"><Label>Início</Label><Input type="date" required value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-2"><Label>Fim</Label><Input type="date" value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} /></div>
          <div className="space-y-2 md:col-span-5"><Label>Descrição / regras</Label><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <Button type="submit" className="self-end" disabled={create.isPending}>Criar</Button>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {list.data?.map((c) => (
          <div key={c.id} className={`rounded-2xl border bg-card p-5 ${c.active ? "" : "opacity-60"}`}>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="text-lg font-semibold">{c.name}</div>
                <div className="text-xs text-muted-foreground">{fmt(c.start_date)} – {fmt(c.end_date)}</div>
              </div>
              <div className="text-xl font-semibold text-primary">{brl(c.bonus_value)}</div>
            </div>
            {c.goal && <p className="mt-3 text-sm"><span className="text-muted-foreground">Meta:</span> {c.goal}</p>}
            {c.description && <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>}
            <Progress c={c} canEdit={canEdit} onDone={done} />
            {canEdit && (
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: c.id, active: !c.active })}>{c.active ? "Encerrar" : "Reativar"}</Button>
                {isMaster && <Button size="sm" variant="ghost" onClick={() => remove.mutate(c.id)}>Excluir</Button>}
              </div>
            )}
          </div>
        ))}
        {list.data?.length === 0 && <p className="text-muted-foreground">Nenhuma campanha cadastrada.</p>}
      </div>
    </div>
  );
}

type Camp = { id: string; target: number | null; current: number; update_note: string | null; updated_at: string };
function Progress({ c, canEdit, onDone }: { c: Camp; canEdit: boolean; onDone: () => void }) {
  const [cur, setCur] = useState(String(c.current ?? 0));
  const [note, setNote] = useState(c.update_note ?? "");
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("campaigns")
        .update({ current: Number(cur || 0), update_note: note || null, updated_at: new Date().toISOString() }).eq("id", c.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Andamento atualizado"); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const pct = c.target ? Math.min(100, Math.round((Number(c.current) / Number(c.target)) * 100)) : null;
  return (
    <div className="mt-4 space-y-2 rounded-xl bg-muted/40 p-3">
      <div className="flex justify-between text-sm">
        <span>Andamento: <b>{Number(c.current)}</b>{c.target ? ` de ${Number(c.target)}` : ""}</span>
        {pct !== null && <span className="text-primary">{pct}%</span>}
      </div>
      {pct !== null && <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>}
      {c.update_note && <p className="text-sm">{c.update_note}</p>}
      <p className="text-xs text-muted-foreground">Atualizado em {new Date(c.updated_at).toLocaleString(locale())}</p>
      {canEdit && (
        <form className="flex flex-wrap gap-2 pt-1" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Input className="w-24" type="number" step="0.01" value={cur} onChange={(e) => setCur(e.target.value)} />
          <Input className="flex-1" placeholder="Recado para a equipe" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" type="submit" disabled={save.isPending}>Atualizar</Button>
        </form>
      )}
    </div>
  );
}
