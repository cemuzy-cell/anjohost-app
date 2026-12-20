import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { insertReservations, parseReservationSheet } from "@/modules/proprietario/lib/import.functions";
import { brl } from "@/modules/proprietario/lib/finance";

type Prop = { id: string; name: string };
type Row = { property_id: string; property_label: string; guest_name: string | null; check_in: string; check_out: string; total_value: number; cleaning_fee?: number; channel_fee?: number; channel?: string | null };

export function ManualReservation({ props }: { props: Prop[] }) {
  const qc = useQueryClient();
  const save = useServerFn(insertReservations);
  const [f, setF] = useState({ property_id: "", guest_name: "", check_in: "", check_out: "", total: "" });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.check_out <= f.check_in) return void toast.error("Saída deve ser depois da entrada");
    try {
      await save({ data: { rows: [{ property_id: f.property_id, guest_name: f.guest_name || null, check_in: f.check_in, check_out: f.check_out, total_value: Number(f.total.replace(",", ".")) || 0 }] } });
      toast.success("Reserva lançada"); setF({ ...f, guest_name: "", check_in: "", check_out: "", total: "" }); qc.invalidateQueries();
    } catch (err) { toast.error((err as Error).message); }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Lançar reserva manual (inclusive do passado)</h3>
      <select required value={f.property_id} onChange={(e) => setF({ ...f, property_id: e.target.value })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
        <option value="">Apartamento…</option>
        {props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1"><Label className="text-xs">Hóspede</Label><Input value={f.guest_name} onChange={(e) => setF({ ...f, guest_name: e.target.value })} /></div>
        <div className="space-y-1"><Label className="text-xs">Valor total (R$)</Label><Input value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} inputMode="decimal" required /></div>
        <div className="space-y-1"><Label className="text-xs">Entrada</Label><Input type="date" value={f.check_in} onChange={(e) => setF({ ...f, check_in: e.target.value })} required /></div>
        <div className="space-y-1"><Label className="text-xs">Saída</Label><Input type="date" value={f.check_out} onChange={(e) => setF({ ...f, check_out: e.target.value })} required /></div>
      </div>
      <Button type="submit">Lançar</Button>
    </form>
  );
}

export function SpreadsheetImport() {
  const qc = useQueryClient();
  const parse = useServerFn(parseReservationSheet);
  const save = useServerFn(insertReservations);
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
      toast.success(`${r.rows.length} reservas encontradas — revise antes de confirmar`);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  async function confirm() {
    const ok = rows.filter((r) => r.property_id && r.check_in && r.check_out > r.check_in);
    if (!ok.length) return void toast.error("Nenhuma linha válida");
    setBusy(true);
    try {
      const r = await save({ data: { rows: ok.map(({ property_label: _l, ...x }) => x) } });
      toast.success(`${r.count} reservas lançadas${rows.length - ok.length ? `, ${rows.length - ok.length} ignoradas` : ""}`);
      setRows([]); qc.invalidateQueries();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Enviar planilha (IA organiza no calendário)</h3>
      <p className="text-xs text-muted-foreground">Excel ou CSV com apartamento, hóspede, datas e valor — em qualquer formato. A IA identifica cada reserva; você revisa e confirma.</p>
      <Input type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      {busy && <p className="text-sm text-muted-foreground">Processando…</p>}
      {rows.length > 0 && (
        <>
          <div className="max-h-72 overflow-auto rounded-md border text-xs">
            <table className="w-full">
              <thead className="bg-muted text-left"><tr><th className="p-2">Apto</th><th>Hóspede</th><th>Datas</th><th>Valor</th><th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className={`border-t ${r.property_id ? "" : "text-destructive"}`}>
                    <td className="p-2">{r.property_label}{!r.property_id && " (não encontrado)"}</td>
                    <td>{r.guest_name}</td><td className="whitespace-nowrap">{r.check_in} → {r.check_out}</td><td>{brl(r.total_value - (r.cleaning_fee ?? 0) - (r.channel_fee ?? 0))}{(r.cleaning_fee || r.channel_fee) ? <div className="text-xs text-muted-foreground">total {brl(r.total_value)} · limpeza {brl(r.cleaning_fee ?? 0)} · canal {brl(r.channel_fee ?? 0)}</div> : null}</td>
                    <td><button type="button" className="px-2 text-muted-foreground" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2"><Button onClick={confirm} disabled={busy}>Confirmar lançamento</Button><Button variant="outline" onClick={() => setRows([])}>Descartar</Button></div>
        </>
      )}
    </div>
  );
}
