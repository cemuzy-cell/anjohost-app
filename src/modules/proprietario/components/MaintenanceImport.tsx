import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { insertMaintenance, parseMaintenanceSheet } from "@/modules/proprietario/lib/maintenance.functions";
import { brl } from "@/modules/proprietario/lib/finance";

type Row = { property_id: string; property_label: string; date: string; description: string; amount: number };

export function MaintenanceImport() {
  const qc = useQueryClient();
  const parse = useServerFn(parseMaintenanceSheet);
  const save = useServerFn(insertMaintenance);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: false });
      const csv = wb.SheetNames.map((n) => `# Aba: ${n}\n` + XLSX.utils.sheet_to_csv(wb.Sheets[n]!)).join("\n").slice(0, 200_000);
      const r = await parse({ data: { csv } });
      setRows(r.rows);
      toast.success(`${r.rows.length} manutenções encontradas — revise antes de confirmar`);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  async function confirm() {
    const ok = rows.filter((r) => r.property_id && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.amount > 0);
    if (!ok.length) return void toast.error("Nenhuma linha válida");
    setBusy(true);
    try {
      const r = await save({ data: { rows: ok.map(({ property_label: _l, ...x }) => x) } });
      toast.success(`${r.count} manutenções lançadas${rows.length - ok.length ? `, ${rows.length - ok.length} ignoradas` : ""}`);
      setRows([]); qc.invalidateQueries();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  const total = rows.filter((r) => r.property_id).reduce((s, r) => s + r.amount, 0);
  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Planilha geral de manutenções esporádicas</h3>
      <p className="text-xs text-muted-foreground">Envie Excel ou CSV com as manutenções de vários apartamentos. A IA identifica o apartamento de cada uma e lança como custo excepcional no mês da data (só afeta o resultado do mês). Revise antes de confirmar.</p>
      <Input type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      {busy && <p className="text-sm text-muted-foreground">Processando…</p>}
      {rows.length > 0 && (
        <>
          <div className="max-h-96 overflow-auto rounded-md border text-xs">
            <table className="w-full">
              <thead className="bg-muted text-left"><tr><th className="p-2">Apto</th><th>Data</th><th>Serviço</th><th>Valor</th><th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={`border-t ${r.property_id ? "" : "text-destructive"}`}>
                    <td className="p-2">{r.property_label}{!r.property_id && " (não encontrado)"}</td>
                    <td className="whitespace-nowrap">{r.date}</td><td>{r.description}</td><td>{brl(r.amount)}</td>
                    <td><button type="button" className="px-2 text-muted-foreground" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">Total a lançar: <b>{brl(total)}</b></p>
          <div className="flex gap-2"><Button onClick={confirm} disabled={busy}>Confirmar lançamento</Button><Button variant="outline" onClick={() => setRows([])}>Descartar</Button></div>
        </>
      )}
    </div>
  );
}
