import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { StatusBadge, Stat } from "@/modules/comissoes/components/StatusBadge";
import { brl, useMe } from "@/modules/comissoes/lib/me";

export const Route = createFileRoute("/comissoes/_authenticated/validar")({
  head: () => ({ meta: [{ title: "Validar comissões — Anjo Host Commission" }] }),
  component: Validar,
});

function Validar() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"pendente" | "validada" | "recusada" | "todas">("pendente");
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const all = useQuery({
    queryKey: ["commissions", "all"],
    queryFn: async () => {
      const [{ data: c }, { data: p }] = await Promise.all([
        supabase.from("commissions").select("*, commission_rules(name)").order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name"),
      ]);
      const names = Object.fromEntries((p ?? []).map((x) => [x.id, x.full_name]));
      return (c ?? []).map((x) => ({ ...x, operator_name: names[x.operator_id] ?? "—" }));
    },
  });

  const review = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "validada" | "recusada" }) => {
      const patch = {
        status, reviewer_id: me!.id, reviewed_at: new Date().toISOString(), review_note: notes[id] || null,
        ...(edits[id] !== undefined ? { commission_value: Number(edits[id]) } : {}),
      };
      const { error } = await supabase.from("commissions").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => { toast.success(v.status === "validada" ? "Comissão validada" : "Comissão recusada"); qc.invalidateQueries({ queryKey: ["commissions"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me && (me.role === "operador" || me.role === "closer")) return <p className="text-muted-foreground">Acesso restrito a supervisores.</p>;

  const list = all.data ?? [];
  const shown = filter === "todas" ? list : list.filter((c) => c.status === filter);
  const total = (s: string) => list.filter((c) => c.status === s).reduce((a, c) => a + Number(c.commission_value), 0);

  // ranking por operador (validadas)
  const ranking = Object.values(
    list.filter((c) => c.status === "validada").reduce<Record<string, { name: string; v: number }>>((acc, c) => {
      const e = (acc[c.operator_id] ??= { name: c.operator_name, v: 0 });
      e.v += Number(c.commission_value);
      return acc;
    }, {}),
  ).sort((a, b) => b.v - a.v);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">Validação de comissões</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Aguardando" value={brl(total("pendente"))} tone="text-warning" />
        <Stat label="Validado (equipe)" value={brl(total("validada"))} tone="text-success" />
        <Stat label="Recusado" value={brl(total("recusada"))} tone="text-destructive" />
      </div>

      {ranking.length > 0 && (
        <div className="rounded-2xl border bg-card p-6">
          <h2 className="mb-3 font-semibold">Comissões validadas por pessoa</h2>
          <div className="space-y-2">
            {ranking.map((r) => (
              <div key={r.name} className="flex justify-between text-sm"><span>{r.name}</span><span className="font-medium text-primary">{brl(r.v)}</span></div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {(["pendente", "validada", "recusada", "todas"] as const).map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize">{f}</Button>
        ))}
      </div>

      <div className="space-y-3">
        {shown.map((c) => (
          <div key={c.id} className="grid items-center gap-3 rounded-2xl border bg-card p-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <div className="font-medium">{c.operator_name}</div>
              <div className="text-xs text-muted-foreground">{new Date(c.sale_date + "T12:00").toLocaleDateString(locale())} · {c.commission_rules?.name}</div>
            </div>
            <div className="text-sm text-muted-foreground md:col-span-3">{c.description}{c.quantity != null ? <div>Qtd.: {c.quantity}{c.address && ` · ${c.address}`}</div> : <div>Venda: {brl(c.sale_value)}</div>}</div>
            {c.status === "pendente" ? (
              <>
                <Input className="md:col-span-2" type="number" step="0.01" value={edits[c.id] ?? String(c.commission_value)} onChange={(e) => setEdits({ ...edits, [c.id]: e.target.value })} />
                <Input className="md:col-span-2" placeholder="Observação" value={notes[c.id] ?? ""} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} />
                <div className="flex gap-2 md:col-span-2 md:justify-end">
                  <Button size="sm" onClick={() => review.mutate({ id: c.id, status: "validada" })}>Validar</Button>
                  <Button size="sm" variant="outline" onClick={() => review.mutate({ id: c.id, status: "recusada" })}>Recusar</Button>
                </div>
              </>
            ) : (
              <>
                <div className="font-medium md:col-span-2">{brl(c.commission_value)}</div>
                <div className="text-xs text-muted-foreground md:col-span-2">{c.review_note}</div>
                <div className="md:col-span-2 md:text-right"><StatusBadge status={c.status} /></div>
              </>
            )}
          </div>
        ))}
        {shown.length === 0 && <p className="py-8 text-center text-muted-foreground">Nada por aqui.</p>}
      </div>
    </div>
  );
}
