import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { Logo } from "@/modules/rh/components/Logo";

export const Route = createFileRoute("/rh/_authenticated/fechamento")({
  head: () => ({ meta: [{ title: "Fechamento do mês — Anjo Host ERP" }, { name: "description", content: "Folha de ponto mensal para assinatura." }] }),
  component: Fechamento,
});

const COLS = ["entrada", "saida_intervalo", "volta_intervalo", "saida"] as const;
const hm = (d: string) => new Date(d).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;

function Fechamento() {
  const { data: me } = useMe();
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [userId, setUserId] = useState<string>("");
  useEffect(() => {
    if (me && !userId) setUserId(me.id);
  }, [me, userId]);

  const people = useQuery({
    queryKey: ["fech-people"],
    enabled: !!me,
    queryFn: async () => (await supabase.from("profiles").select("id, full_name, email, cargo").order("full_name")).data ?? [],
  });

  const entries = useQuery({
    queryKey: ["fech", userId, month],
    enabled: !!userId,
    queryFn: async () => {
      const [y, m] = month.split("-").map(Number);
      const start = new Date(y!, m! - 1, 1);
      const end = new Date(y!, m!, 1);
      const { data } = await supabase
        .from("time_entries")
        .select("entry_type, created_at, status")
        .eq("user_id", userId)
        .neq("status", "rejeitado")
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
        .order("created_at");
      return data ?? [];
    },
  });

  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y!, m!, 0).getDate();
  const person = people.data?.find((p) => p.id === userId);

  let totalMin = 0;
  let pend = 0;
  const rows = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const date = new Date(y!, m! - 1, day);
    const list = (entries.data ?? []).filter((e) => new Date(e.created_at).getDate() === day);
    const cell: Record<string, string | undefined> = {};
    for (const c of COLS) cell[c] = list.find((e) => e.entry_type === c)?.created_at;
    pend += list.filter((e) => e.status === "pendente").length;
    const t = (k: string) => (cell[k] ? new Date(cell[k]!).getTime() : null);
    let mins = 0;
    const a = t("entrada"), b = t("saida_intervalo"), c = t("volta_intervalo"), d = t("saida");
    if (a && b) mins += (b - a) / 60000;
    if (c && d) mins += (d - c) / 60000;
    if (a && d && !b && !c) mins += (d - a) / 60000;
    totalMin += mins;
    return { day, date, cell, mins, weekend: date.getDay() === 0 || date.getDay() === 6 };
  });

  const monthLabel = new Date(y!, m! - 1, 1).toLocaleDateString(locale(), { month: "long", year: "numeric" });
  const canPick = me?.isRH || me?.isGestor || me?.isMaster;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end gap-3 print:hidden">
        <h1 className="mr-auto text-3xl font-semibold">Fechamento do mês</h1>
        {canPick && (
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={userId} onChange={(e) => setUserId(e.target.value)}>
            {people.data?.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
          </select>
        )}
        <input type="month" className="h-9 rounded-md border bg-background px-2 text-sm" value={month} onChange={(e) => setMonth(e.target.value)} />
        <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir</Button>
      </div>
      {pend > 0 && <p className="mb-4 rounded-lg bg-warning/20 p-3 text-sm print:hidden">Há {pend} registro(s) pendente(s) de aprovação neste mês.</p>}

      <div className="rounded-xl border bg-card p-8 text-card-foreground print:rounded-none print:border-0 print:p-0 print-sheet">
        <div className="flex items-center justify-between border-b pb-4">
          <div className="rounded-md bg-secondary px-3 py-2"><Logo className="h-10" /></div>
          <div className="text-right">
            <h2 className="text-lg font-semibold">Folha de Ponto — Fechamento Mensal</h2>
            <p className="text-sm capitalize">{monthLabel}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 py-4 text-sm">
          <p><span className="text-muted-foreground">Funcionário:</span> <strong>{person?.full_name || person?.email}</strong></p>
          <p><span className="text-muted-foreground">Cargo:</span> {person?.cargo || "—"}</p>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted">
              {["Dia", "Entrada", "Saída interv.", "Volta interv.", "Saída", "Horas", "Rubrica"].map((h) => (
                <th key={h} className="border px-2 py-1.5 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.day} className={r.weekend ? "bg-muted/60" : ""}>
                <td className="border px-2 py-1 capitalize">{String(r.day).padStart(2, "0")} {r.date.toLocaleDateString(locale(), { weekday: "short" })}</td>
                {COLS.map((c) => <td key={c} className="border px-2 py-1 tabular-nums">{r.cell[c] ? hm(r.cell[c]!) : ""}</td>)}
                <td className="border px-2 py-1 tabular-nums">{r.mins ? fmtMin(r.mins) : ""}</td>
                <td className="border px-2 py-1 w-24"></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td colSpan={5} className="border px-2 py-1.5 text-right">Total de horas no mês</td>
              <td className="border px-2 py-1.5 tabular-nums">{fmtMin(totalMin)}</td>
              <td className="border"></td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-4 text-xs text-muted-foreground">
          Declaro que os horários acima correspondem à minha jornada de trabalho no período.
        </p>
        <div className="mt-14 grid grid-cols-2 gap-12 text-center text-sm">
          <div><div className="border-t border-foreground pt-1">{person?.full_name || "Funcionário"}</div><p className="text-xs text-muted-foreground">Assinatura do funcionário</p></div>
          <div><div className="border-t border-foreground pt-1">Responsável / RH</div><p className="text-xs text-muted-foreground">Assinatura do gestor</p></div>
        </div>
        <p className="mt-8 text-center text-xs text-muted-foreground">Local e data: ______________________, ____/____/______</p>
      </div>
    </div>
  );
}
