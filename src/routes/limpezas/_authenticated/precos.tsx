import { createFileRoute } from "@tanstack/react-router";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { SIZE_LABEL, useMe, usePrices, type AptSize } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/precos")({
  head: () => ({
    meta: [
      { title: "Precificação — Anjo Host" },
      { name: "description", content: "Tabela de preços por tipo de limpeza e tamanho do apartamento." },
      { property: "og:title", content: "Precificação — Anjo Host" },
      { property: "og:description", content: "Tabela de preços por tipo de limpeza e tamanho do apartamento." },
    ],
  }),
  component: Prices,
});

const SIZES = Object.keys(SIZE_LABEL) as AptSize[];

function Prices() {
  const { data: me } = useMe();
  if (me && !me.isMaster) return <p className="text-sm text-muted-foreground">Apenas Master.</p>;
  if (!me) return null;
  return <PricesInner />;
}

function PricesInner() {
  const qc = useQueryClient();
  const { data: prices = [] } = usePrices();
  const types = Array.from(new Set(prices.map((p) => p.cleaning_type)));
  const [newType, setNewType] = useState("");
  const [laundry, setLaundry] = useState(false);

  const upsert = useMutation({
    mutationFn: async (row: { size: AptSize; cleaning_type: string; price?: number; price_laundry?: number; cleaner_pay?: number }) => {
      const cur = prices.find((p) => p.size === row.size && p.cleaning_type === row.cleaning_type);
      const { error } = await supabase.from("price_table").upsert(
        { size: row.size, cleaning_type: row.cleaning_type, price: row.price ?? cur?.price ?? 0, price_laundry: row.price_laundry ?? cur?.price_laundry ?? 0, cleaner_pay: row.cleaner_pay ?? cur?.cleaner_pay ?? 0 },
        { onConflict: "size,cleaning_type" },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["prices"] }),
    onError: (e) => toast.error((e as Error).message),
  });

  async function addType() {
    if (!newType.trim()) return;
    for (const s of SIZES) await upsert.mutateAsync({ size: s, cleaning_type: newType.trim(), price: 0, cleaner_pay: 0 });
    setNewType("");
  }

  return (
    <>
      <PageHeader eyebrow="Por limpeza e tamanho do apartamento" title="Precificação">
        <Input value={newType} onChange={(e) => setNewType(e.target.value)} placeholder="Novo tipo de limpeza" className="w-56 bg-card" />
        <Button className="rounded-full" onClick={addType}><Plus className="size-4" /> Adicionar</Button>
      </PageHeader>
      <div className="mb-5 inline-flex rounded-full border bg-card p-1">
        {([false, true] as const).map((v) => (
          <button key={String(v)} onClick={() => setLaundry(v)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${laundry === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-primary"}`}>
            {v ? "Com lavanderia" : "Sem lavanderia"}
          </button>
        ))}
      </div>
      <div className="space-y-6">
        {types.map((t) => (
          <section key={t} className="panel overflow-x-auto">
            <h2 className="border-b px-5 py-3 text-xl font-bold">{t} · {laundry ? "com lavanderia" : "sem lavanderia"}</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-5 py-2">Tamanho</th><th className="px-5 py-2">Preço ao cliente</th></tr>
              </thead>
              <tbody className="divide-y">
                {SIZES.map((s) => {
                  const p = prices.find((x) => x.size === s && x.cleaning_type === t);
                  const val = laundry ? p?.price_laundry : p?.price;
                  return (
                    <tr key={s}>
                      <td className="px-5 py-2 font-medium">{SIZE_LABEL[s]}</td>
                      <td className="px-5 py-2">
                        <div className="w-56"><CampoSalvar key={String(laundry)} type="number" step="0.01" className="w-32" valor={String(val ?? 0)}
                          validar={(t) => (t.trim() === "" || Number.isFinite(Number(t.replace(",", "."))) ? null : "Valor inválido")}
                          onSalvar={(v) => upsert.mutateAsync(laundry
                            ? { size: s, cleaning_type: t, price_laundry: +v.replace(",", ".") }
                            : { size: s, cleaning_type: t, price: +v.replace(",", ".") })} /></div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Os valores são salvos ao sair do campo e aplicados às novas limpezas agendadas.</p>
    </>
  );
}
