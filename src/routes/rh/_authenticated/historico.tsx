import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe, ENTRY_LABELS } from "@/modules/rh/hooks/use-me";
import { StatusBadge } from "./painel";

export const Route = createFileRoute("/rh/_authenticated/historico")({
  head: () => ({ meta: [{ title: "Meu histórico — Anjo Host ERP" }, { name: "description", content: "Histórico de pontos." }] }),
  component: Historico,
});

function Historico() {
  const { data: me } = useMe();
  const q = useQuery({
    queryKey: ["historico", me?.id],
    enabled: !!me,
    queryFn: async () => {
      const { data } = await supabase
        .from("time_entries")
        .select("id, entry_type, created_at, status, note, distance_m")
        .eq("user_id", me!.id)
        .order("created_at", { ascending: false })
        .limit(200);
      return data ?? [];
    },
  });

  const byDay = new Map<string, NonNullable<typeof q.data>>();
  for (const e of q.data ?? []) {
    const k = new Date(e.created_at).toLocaleDateString(locale(), { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-semibold">Meu histórico</h1>
      <div className="mt-6 space-y-4">
        {byDay.size === 0 && <p className="text-muted-foreground">Nenhum registro.</p>}
        {[...byDay.entries()].map(([day, entries]) => (
          <div key={day} className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold capitalize">{day}</h2>
            <ul className="mt-3 divide-y">
              {[...entries].reverse().map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="w-36">{ENTRY_LABELS[e.entry_type]}</span>
                  <span className="tabular-nums font-medium">{new Date(e.created_at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="flex-1 text-muted-foreground text-xs">{e.note}</span>
                  <StatusBadge status={e.status} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
