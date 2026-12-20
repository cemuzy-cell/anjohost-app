import { useQuery } from "@tanstack/react-query";
import { Fragment, useMemo, useState } from "react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { toast } from "sonner";
import { brl, channelLabel, type Reservation } from "@/modules/proprietario/lib/finance";
import { commissionsForMonth, type CommissionProp } from "@/modules/proprietario/lib/commissions";

const fmt = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const monthBounds = (m: string) => {
  const [y = 0, mo = 1] = m.split("-").map(Number);
  const end = new Date(y, mo, 1);
  return { start: `${m}-01`, end: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-01` };
};

export function Commissions() {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const [month, setMonth] = useState(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`);
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");

  const base = useQuery({
    queryKey: ["commissions-base"],
    queryFn: async () => {
      const [p, po, pr] = await Promise.all([
        supabase.from("properties").select("id,name,admin_fee_pct,retain_cleaning_fee,owner_id").order("name"),
        supabase.from("property_owners").select("property_id,user_id"),
        supabase.from("profiles").select("id,full_name,email"),
      ]);
      if (p.error) throw p.error;
      const people = new Map((pr.data ?? []).map((x) => [x.id, x]));
      const owners = new Map<string, Set<string>>();
      for (const x of p.data ?? []) if (x.owner_id) owners.set(x.id, new Set([x.owner_id]));
      for (const x of po.data ?? []) owners.set(x.property_id, (owners.get(x.property_id) ?? new Set()).add(x.user_id));
      const ownerInfo = (pid: string) => [...(owners.get(pid) ?? [])].map((id) => people.get(id)).filter(Boolean) as { full_name: string | null; email: string | null }[];
      return { props: (p.data ?? []) as (CommissionProp & { owner_id: string | null })[], ownerInfo };
    },
  });

  const res = useQuery({
    queryKey: ["commissions-res", month],
    queryFn: async () => {
      const { start, end } = monthBounds(month);
      const all: Reservation[] = [];
      for (let i = 0; i < 20; i++) {
        const { data, error } = await supabase.from("reservations").select("*").lt("check_in", end).gte("check_out", start).order("id").range(i * 1000, i * 1000 + 999);
        if (error) throw error;
        all.push(...((data ?? []) as Reservation[]));
        if (!data || data.length < 1000) break;
      }
      return all;
    },
  });

  const rows = useMemo(() => (base.data && res.data ? commissionsForMonth(month, base.data.props, res.data) : []), [base.data, res.data, month]);
  const ownersText = (pid: string) => (base.data?.ownerInfo(pid) ?? []).map((o) => o.full_name || o.email || "").filter(Boolean).join(", ");
  const shown = useMemo(() => {
    const t = text.trim().toLowerCase();
    return t ? rows.filter((r) => `${r.property.name} ${ownersText(r.property.id)}`.toLowerCase().includes(t)) : rows;
  }, [rows, text, base.data]);
  const tot = shown.reduce((s, r) => ({ gross: s.gross + r.gross, commission: s.commission + r.commission, n: s.n + r.reservations.length }), { gross: 0, commission: 0, n: 0 });

  async function exportXlsx() {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      const sum = shown.map((r) => {
        const o = base.data?.ownerInfo(r.property.id) ?? [];
        return {
          Apartamento: r.property.name, Proprietários: o.map((x) => x.full_name).filter(Boolean).join(", "), "E-mails": o.map((x) => x.email).filter(Boolean).join(", "),
          Reservas: r.reservations.length, "Receita base (R$)": r.gross, "% administração": Number(r.property.admin_fee_pct),
          "Comissão de administração (R$)": r.commission,
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sum), "Por apartamento");
      const det = shown.flatMap((r) => r.reservations.map((x) => ({
        Apartamento: r.property.name, Hóspede: x.r.guest_name ?? "", "Check-in": fmt(x.r.check_in), "Check-out": fmt(x.r.check_out), Canal: channelLabel(x.r),
        "Base (R$)": x.value, "% administração": Number(r.property.admin_fee_pct), "Comissão de administração (R$)": x.commission,
      })));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(det), "Reservas");
      XLSX.writeFile(wb, `Comissoes_Anjohost_${month}.xlsx`);
    } catch (e) { toast.error((e as Error).message); }
  }

  const loading = base.isLoading || res.isLoading;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="space-y-1"><Label className="text-xs">Mês de competência</Label><Input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Apartamento ou proprietário</Label><Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Buscar…" /></div>
        <Button onClick={exportXlsx} disabled={!shown.length}>Baixar planilha para emissão</Button>
        <p className="ml-auto max-w-sm text-xs text-muted-foreground">Mesma regra do painel do proprietário: Airbnb e diretas no mês do check-in; Booking, Expedia e Decolar no mês do check-out. Canceladas não entram.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card label="Apartamentos" value={String(shown.length)} hint={`${tot.n} reservas`} />
        <Card label="Receita base" value={brl(tot.gross)} />
        <Card label="Comissão de administração a faturar" value={brl(tot.commission)} highlight />
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Apartamento</th><th>Proprietário(s)</th><th className="text-right">Reservas</th><th className="text-right">Receita base</th><th className="text-right">%</th><th className="pr-3 text-right">Comissão de administração</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <Fragment key={r.property.id}>
                <tr className="cursor-pointer border-t hover:bg-muted/50" onClick={() => setOpen(open === r.property.id ? null : r.property.id)}>
                  <td className="p-3 font-medium">{open === r.property.id ? "▾" : "▸"} {r.property.name}</td>
                  <td>{ownersText(r.property.id) || <span className="text-destructive">sem proprietário</span>}</td>
                  <td className="text-right">{r.reservations.length}</td>
                  <td className="text-right">{brl(r.gross)}</td>
                  <td className="text-right">{Number(r.property.admin_fee_pct)}%</td>
                  <td className="pr-3 text-right font-semibold">{brl(r.commission)}</td>
                </tr>
                {open === r.property.id && r.reservations.map((x) => (
                  <tr key={x.r.id} className="border-t bg-muted/30 text-xs">
                    <td className="p-2 pl-8" colSpan={2}>{x.r.guest_name || "Hóspede"} · {channelLabel(x.r)}</td>
                    <td className="text-right whitespace-nowrap" colSpan={2}>{fmt(x.r.check_in)} → {fmt(x.r.check_out)} · {brl(x.value)}</td>
                    <td />
                    <td className="pr-3 text-right">{brl(x.commission)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
          {shown.length > 0 && (
            <tfoot className="border-t bg-muted font-semibold">
              <tr><td className="p-3" colSpan={2}>Total</td><td className="text-right">{tot.n}</td><td className="text-right">{brl(tot.gross)}</td><td /><td className="pr-3 text-right">{brl(tot.commission)}</td></tr>
            </tfoot>
          )}
        </table>
        {loading && <p className="p-4 text-muted-foreground">Carregando…</p>}
        {!loading && !shown.length && <p className="p-4 text-muted-foreground">Nenhuma comissão neste mês.</p>}
      </div>
    </div>
  );
}

function Card({ label, value, hint, highlight }: { label: string; value: string; hint?: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? "border-primary bg-primary/10" : "bg-card"}`}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
