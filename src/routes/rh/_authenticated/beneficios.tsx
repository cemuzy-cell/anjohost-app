import { locale, moeda } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/_authenticated/beneficios")({
  head: () => ({ meta: [{ title: "Benefícios — Anjo Host ERP" }, { name: "description", content: "Créditos de Alelo e VT dos funcionários." }] }),
  component: Page,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const brl = (n: number) => Number(n).toLocaleString(locale(), { style: "currency", currency: moeda() });
const num = (v: string) => Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v) || 0;

function Page() {
  const { data: me } = useMe();
  const staff = !!(me?.isMaster || me?.isRH);
  const qc = useQueryClient();
  const [f, setF] = useState({ recordId: "", month: new Date().toISOString().slice(0, 7), alelo: "", vt: "", note: "" });

  const recs = useQuery({ queryKey: ["recs-min"], queryFn: async () => ((await db.from("employee_records").select("id, full_name").order("full_name")).data ?? []) as { id: string; full_name: string }[] });
  const list = useQuery({ queryKey: ["benefits"], queryFn: async () => ((await db.from("benefits").select("id, month, alelo, vt, note, employee_records(full_name)").order("month", { ascending: false })).data ?? []) as { id: string; month: string; alelo: number; vt: number; note: string | null; employee_records: { full_name: string } | null }[] });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.recordId) return void toast.error("Escolha o funcionário.");
    const { error } = await db.from("benefits").upsert({ record_id: f.recordId, month: f.month, alelo: num(f.alelo), vt: num(f.vt), note: f.note || null }, { onConflict: "record_id,month" });
    if (error) return void toast.error("Erro ao salvar.");
    toast.success("Crédito lançado.");
    setF({ ...f, alelo: "", vt: "", note: "" });
    qc.invalidateQueries({ queryKey: ["benefits"] });
  }
  async function remove(id: string) {
    if (!confirm("Remover este lançamento?")) return;
    await db.from("benefits").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["benefits"] });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-3xl font-semibold">Benefícios</h1>
      <p className="text-muted-foreground">Créditos mensais de Alelo e Vale-Transporte.</p>
      {staff && (
        <form onSubmit={save} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-5 sm:items-end">
          <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Funcionário</Label>
            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.recordId} onChange={(e) => setF({ ...f, recordId: e.target.value })}>
              <option value="">—</option>
              {(recs.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
            </select></div>
          <div className="space-y-1"><Label className="text-xs">Mês</Label><Input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Alelo (R$)</Label><Input value={f.alelo} onChange={(e) => setF({ ...f, alelo: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">VT (R$)</Label><Input value={f.vt} onChange={(e) => setF({ ...f, vt: e.target.value })} /></div>
          <div className="space-y-1 sm:col-span-4"><Label className="text-xs">Observação</Label><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
          <Button>Lançar</Button>
        </form>
      )}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground"><tr><th className="p-3">Funcionário</th><th className="p-3">Mês</th><th className="p-3">Alelo</th><th className="p-3">VT</th><th className="p-3">Obs.</th><th /></tr></thead>
          <tbody>
            {(list.data ?? []).map((b) => (
              <tr key={b.id} className="border-t">
                <td className="p-3 font-medium">{b.employee_records?.full_name}</td>
                <td className="p-3">{b.month.split("-").reverse().join("/")}</td>
                <td className="p-3">{brl(b.alelo)}</td><td className="p-3">{brl(b.vt)}</td>
                <td className="p-3">{b.note ?? "—"}</td>
                <td className="p-3">{staff && <button aria-label="Remover" onClick={() => remove(b.id)}><Trash2 className="h-4 w-4 text-destructive" /></button>}</td>
              </tr>
            ))}
            {list.data?.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhum lançamento.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
