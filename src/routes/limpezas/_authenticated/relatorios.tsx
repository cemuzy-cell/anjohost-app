import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Printer } from "lucide-react";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { brl, fmtDate, isoDate, useMe } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatório de fechamento — Anjo Host" },
      { name: "description", content: "Fechamento por período e cliente." },
      { property: "og:title", content: "Relatório de fechamento — Anjo Host" },
      { property: "og:description", content: "Fechamento por período e cliente." },
    ],
  }),
  component: Reports,
});

function Reports() {
  const { data: me } = useMe();
  if (!me) return null;
  if (!me.isMaster && me.role !== "client") return <p className="text-sm text-muted-foreground">Apenas Master e clientes.</p>;
  return <ReportsInner />;
}

function ReportsInner() {
  const { data: me } = useMe();
  const isSup = me?.role === "supervisor";
  const now = new Date();
  const [from, setFrom] = useState(isoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)));

  const { data: rows = [] } = useQuery({
    queryKey: ["report", from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cleanings")
        .select("*, apartments(name, company_id, companies(name))")
        .gte("scheduled_date", from)
        .lte("scheduled_date", to)
        .eq("status", "concluida")
        .order("scheduled_date");
      if (error) throw error;
      return data;
    },
  });

  const { data: linen = [] } = useQuery({
    queryKey: ["linen-report", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from("linen_rentals").select("*, companies(name)").lte("start_date", to);
      if (error) throw error;
      return data.filter((l) => !l.end_date || l.end_date >= from);
    },
  });

  const total = rows.reduce((s, r) => s + Number(r.price), 0);
  const linenTotal = linen.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0);

  const byCompany = group(rows, (r) => r.apartments?.companies?.name ?? "Sem cliente");

  return (
    <>
      <PageHeader eyebrow={`${fmtDate(from)} – ${fmtDate(to)}`} title={isSup ? "Relatório de fechamento" : "Relatório de limpezas"}>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40 bg-card" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40 bg-card" />
        <Button variant="outline" className="rounded-full" onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Button>
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Limpezas concluídas" value={String(rows.length)} />
        <Kpi label="Valor limpezas" value={brl(total)} />
        <Kpi label="Enxoval" value={brl(linenTotal)} />
        <Kpi label="Total do período" value={brl(total + linenTotal)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {isSup && <Summary title="Por cliente" data={byCompany} field="price" />}
      </div>

      <section className="panel mt-6 overflow-x-auto">
        <h2 className="border-b px-5 py-3 text-xl font-bold">Limpezas do período</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="px-5 py-2">Data</th><th className="px-5 py-2">Apartamento</th><th className="px-5 py-2">Tipo</th><th className="px-5 py-2">Status</th><th className="px-5 py-2 text-right">Valor</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-5 py-2">{fmtDate(r.scheduled_date)}</td>
                <td className="px-5 py-2 font-medium">{r.apartments?.name}</td>
                <td className="px-5 py-2">{r.cleaning_type}</td>
                <td className="px-5 py-2"><StatusBadge status={r.status} /></td>
                <td className="px-5 py-2 text-right font-semibold">{brl(r.price)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-6 text-center text-muted-foreground">Nenhuma limpeza concluída no período.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function group<T extends { price: number; cleaner_pay: number }>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, { count: number; price: number; cleaner_pay: number }>();
  rows.forEach((r) => {
    const k = key(r);
    const cur = m.get(k) ?? { count: 0, price: 0, cleaner_pay: 0 };
    cur.count++;
    cur.price += Number(r.price);
    cur.cleaner_pay += Number(r.cleaner_pay);
    m.set(k, cur);
  });
  return Array.from(m.entries());
}

function Summary({ title, data, field }: { title: string; data: [string, { count: number; price: number; cleaner_pay: number }][]; field: "price" | "cleaner_pay" }) {
  return (
    <section className="panel p-5">
      <span className="eyebrow">{title}</span>
      <div className="mt-3 divide-y">
        {data.length === 0 && <p className="text-sm text-muted-foreground">Sem dados.</p>}
        {data.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between py-2 text-sm">
            <span className="font-medium">{k} <span className="text-muted-foreground">· {v.count}</span></span>
            <span className="font-semibold">{brl(v[field])}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-display text-2xl font-bold">{value}</p>
    </div>
  );
}
