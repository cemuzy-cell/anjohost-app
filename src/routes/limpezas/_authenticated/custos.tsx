import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { brl, fmtDate, isoDate, useMe } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/custos")({
  head: () => ({
    meta: [
      { title: "Custo operacional — Anjo Host" },
      { name: "description", content: "Custos com insumos, transporte e equipe por período." },
      { property: "og:title", content: "Custo operacional — Anjo Host" },
      { property: "og:description", content: "Custos com insumos, transporte e equipe por período." },
    ],
  }),
  component: Costs,
});

const CATS = { insumos: "Insumos", transporte: "Transporte", equipe: "Equipe" } as const;
type Cat = keyof typeof CATS;

function Costs() {
  const { data: me } = useMe();
  if (me && !me.isMaster) return <p className="text-sm text-muted-foreground">Apenas Master.</p>;
  if (!me) return null;
  return <CostsInner />;
}

function CostsInner() {
  const qc = useQueryClient();
  const now = new Date();
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  const [f, setF] = useState({ category: "insumos" as Cat, description: "", amount: "", cost_date: isoDate(now) });

  const { data: rows = [] } = useQuery({
    queryKey: ["costs", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from("operating_costs").select("*").gte("cost_date", from).lte("cost_date", to).order("cost_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("operating_costs").insert({ ...f, amount: Number(f.amount.replace(",", ".")) || 0 });
      if (error) throw error;
    },
    onSuccess: () => { setF({ ...f, description: "", amount: "" }); qc.invalidateQueries({ queryKey: ["costs"] }); toast.success("Custo lançado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("operating_costs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["costs"] }),
  });

  const sum = (c?: Cat) => rows.filter((r) => !c || r.category === c).reduce((s, r) => s + Number(r.amount), 0);
  const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";

  return (
    <>
      <PageHeader eyebrow={`${fmtDate(from)} – ${fmtDate(to)}`} title="Custo operacional">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40 bg-card" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40 bg-card" />
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(CATS) as Cat[]).map((c) => (
          <div key={c} className="panel p-4"><p className="eyebrow">{CATS[c]}</p><p className="mt-1 font-display text-2xl font-bold">{brl(sum(c))}</p></div>
        ))}
        <div className="panel bg-wine-gradient p-4 text-primary-foreground"><p className="text-xs font-semibold uppercase tracking-wide">Total</p><p className="mt-1 font-display text-2xl font-bold">{brl(sum())}</p></div>
      </div>

      <section className="panel mb-6 p-5">
        <span className="eyebrow">Lançar custo</span>
        <form className="mt-3 grid gap-3 md:grid-cols-5" onSubmit={(e) => { e.preventDefault(); if (f.description.trim()) add.mutate(); }}>
          <select className={sel} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Cat })}>
            {(Object.keys(CATS) as Cat[]).map((c) => <option key={c} value={c}>{CATS[c]}</option>)}
          </select>
          <Input required placeholder="Descrição" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className="md:col-span-2" />
          <Input required inputMode="decimal" placeholder="Valor (R$)" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
          <div className="flex gap-2">
            <Input type="date" value={f.cost_date} onChange={(e) => setF({ ...f, cost_date: e.target.value })} />
            <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Lançar"><Plus className="size-4" /></Button>
          </div>
        </form>
      </section>

      <section className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="p-4">Data</th><th className="p-4">Categoria</th><th className="p-4">Descrição</th><th className="p-4 text-right">Valor</th><th /></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="p-4">{fmtDate(r.cost_date)}</td>
                <td className="p-4">{CATS[r.category as Cat] ?? r.category}</td>
                <td className="p-4 font-medium">{r.description}</td>
                <td className="p-4 text-right font-semibold">{brl(r.amount)}</td>
                <td className="p-4 text-right"><Button size="icon" variant="ghost" aria-label="Apagar" onClick={() => del.mutate(r.id)}><Trash2 className="size-4" /></Button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Nenhum custo no período.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
