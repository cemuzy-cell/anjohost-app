import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileBarChart, Loader2 } from "lucide-react";
import { getOwnerReportData, listOwnerProperties } from "@/modules/atendimento/lib/owner-report.functions";
import { currentMonth } from "@/modules/atendimento/lib/owner-report-rules";
import { Button } from "@/modules/atendimento/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/atendimento/components/ui/dialog";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Label } from "@/modules/atendimento/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/atendimento/components/ui/select";

function deliverFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Monthly reservations report for an owner, built with the same rules and layout as the Investor Hub panel. */
export function OwnerReportDialog({
  open,
  onOpenChange,
  conversationId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversationId: string;
}) {
  const list = useServerFn(listOwnerProperties);
  const fetchReport = useServerFn(getOwnerReportData);
  const [propertyId, setPropertyId] = useState("");
  const [month, setMonth] = useState(() => currentMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ blob: Blob; filename: string } | null>(null);

  const props = useQuery({
    queryKey: ["owner-report-properties", conversationId],
    queryFn: () => list({ data: { conversationId } }),
    enabled: open,
    staleTime: 5 * 60_000,
  });

  const result = props.data;
  const options = useMemo(() => {
    if (!result?.ok) return [];
    const first = new Set(result.suggested);
    return [...result.properties].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || a.name.localeCompare(b.name));
  }, [result]);

  useEffect(() => {
    if (result?.ok && !propertyId && result.suggested[0]) setPropertyId(result.suggested[0]);
  }, [result, propertyId]);

  useEffect(() => {
    setFile(null);
    setError(null);
  }, [propertyId, month]);

  const generate = async () => {
    if (!propertyId || !month) return;
    setBusy(true);
    setError(null);
    setFile(null);
    try {
      const r = await fetchReport({ data: { propertyId, month } });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      const { buildMonthlyReport } = await import("@/modules/atendimento/lib/owner-report/report");
      const [y, m] = month.split("-").map(Number) as [number, number];
      const rep = r.report;
      setFile(
        await buildMonthlyReport({
          propertyName: rep.property.name,
          ownerName: rep.owner_name ?? null,
          month: new Date(y, m - 1, 1),
          adminPct: Number(rep.property.admin_fee_pct),
          reservations: rep.reservations,
          costs: rep.costs,
          rent: Number(rep.property.traditional_rent ?? 0),
          retain: rep.property.retain_cleaning_fee,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível gerar o relatório");
    } finally {
      setBusy(false);
    }
  };

  const suggested = result?.ok ? new Set(result.suggested) : new Set<string>();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileBarChart className="size-5 text-primary" /> Relatório de reservas do mês
          </DialogTitle>
          <DialogDescription>
            O mesmo relatório do painel do proprietário no Investor Hub, em PDF.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Apartamento</Label>
            {props.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Buscando apartamentos no Investor Hub…
              </p>
            ) : result && !result.ok ? (
              <p className="text-sm text-destructive">{result.error}</p>
            ) : (
              <Select value={propertyId} onValueChange={setPropertyId}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha o apartamento" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                      {p.owners.length ? ` · ${p.owners.join(", ")}` : ""}
                      {suggested.has(p.id) ? " (deste proprietário)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="owner-report-month">Mês</Label>
            <Input
              id="owner-report-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {file && <p className="text-sm text-muted-foreground">Relatório pronto: {file.filename}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          {file ? (
            <Button onClick={() => deliverFile(file.blob, file.filename)}>
              <Download /> Baixar PDF
            </Button>
          ) : (
            <Button onClick={() => void generate()} disabled={!propertyId || !month || busy}>
              {busy ? <Loader2 className="animate-spin" /> : <FileBarChart />}
              {busy ? "Gerando…" : "Gerar relatório"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
