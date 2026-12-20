import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Input } from "@/modules/limpezas/components/ui/input";
import { fmtDate, isoDate, useTeam, type ChecklistItem } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/realizadas")({
  head: () => ({
    meta: [
      { title: "Faxinas realizadas — Anjo Host" },
      { name: "description", content: "Todas as limpezas concluídas com check-list e fotos." },
      { property: "og:title", content: "Faxinas realizadas — Anjo Host" },
      { property: "og:description", content: "Todas as limpezas concluídas com check-list e fotos." },
    ],
  }),
  component: Done,
});

function Done() {
  const [from, setFrom] = useState(isoDate(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(isoDate(new Date()));
  const [cleaner, setCleaner] = useState("");
  const { data: team = [] } = useTeam();
  const nameOf = (id: string | null) => team.find((t) => t.id === id)?.full_name ?? "—";

  const { data = [], isLoading } = useQuery({
    queryKey: ["realizadas", from, to, cleaner],
    queryFn: async () => {
      let q = supabase
        .from("cleanings")
        .select("id, scheduled_date, completed_at, cleaning_type, cleaner_id, checklist, apartments(name), cleaning_media(id, phase)")
        .eq("status", "concluida")
        .gte("scheduled_date", from)
        .lte("scheduled_date", to)
        .order("scheduled_date", { ascending: false });
      if (cleaner) q = q.eq("cleaner_id", cleaner);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";
  return (
    <>
      <PageHeader eyebrow="Histórico" title="Faxinas realizadas">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
        <select className={sel} value={cleaner} onChange={(e) => setCleaner(e.target.value)}>
          <option value="">Todas as faxineiras</option>
          {team.filter((t) => t.roles.includes("cleaner")).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>
      </PageHeader>
      <section className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="p-4">Data</th><th className="p-4">Apartamento</th><th className="p-4">Faxineira</th><th className="p-4">Check-list</th><th className="p-4">Fotos antes/depois</th><th className="p-4"></th></tr>
          </thead>
          <tbody className="divide-y">
            {isLoading && <tr><td className="p-4 text-muted-foreground" colSpan={6}>Carregando…</td></tr>}
            {!isLoading && data.length === 0 && <tr><td className="p-4 text-muted-foreground" colSpan={6}>Nenhuma faxina concluída no período.</td></tr>}
            {data.map((c) => {
              const list = (c.checklist as ChecklistItem[]) ?? [];
              const done = list.filter((x) => x.done).length;
              const missing = list.filter((x) => !x.done).map((x) => x.label);
              const before = c.cleaning_media.filter((m) => m.phase === "antes").length;
              const after = c.cleaning_media.filter((m) => m.phase === "depois").length;
              return (
                <tr key={c.id}>
                  <td className="p-4">{fmtDate(c.scheduled_date)}<div className="text-xs text-muted-foreground">{c.cleaning_type}</div></td>
                  <td className="p-4 font-medium">{c.apartments?.name}</td>
                  <td className="p-4">{nameOf(c.cleaner_id)}</td>
                  <td className="p-4">
                    <span className={done === list.length ? "font-semibold text-success" : "font-semibold text-warning"}>{done}/{list.length}</span>
                    {missing.length > 0 && <div className="text-xs text-muted-foreground">Faltou: {missing.join(", ")}</div>}
                  </td>
                  <td className="p-4">{before} / {after}</td>
                  <td className="p-4"><Link to="/limpezas/limpeza/$id" params={{ id: c.id }} className="font-semibold text-primary hover:underline">Abrir</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
