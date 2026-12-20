import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { LinenKitAdvisor } from "@/modules/limpezas/components/LinenKitAdvisor";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/limpezas/components/ui/dialog";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { brl, fmtDate, isoDate, useApartments, useCompanies, useMe } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/enxoval")({
  head: () => ({
    meta: [
      { title: "Aluguel de enxoval — Anjo Host" },
      { name: "description", content: "Controle do enxoval alugado para cada cliente e apartamento." },
      { property: "og:title", content: "Aluguel de enxoval — Anjo Host" },
      { property: "og:description", content: "Controle do enxoval alugado para cada cliente e apartamento." },
    ],
  }),
  component: Linen,
});

const ITEMS = ["Jogo de lençóis casal", "Jogo de lençóis solteiro", "Kit de toalhas", "Toalha de rosto", "Edredom", "Manta", "Travesseiro", "Tapete de banheiro"];

function Linen() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const isSup = me?.role === "supervisor";
  const { data = [] } = useQuery({
    queryKey: ["linen"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("linen_rentals")
        .select("*, companies(name), apartments(name)")
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const finish = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("linen_rentals").update({ status: "devolvido", end_date: isoDate(new Date()) }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["linen"] }),
  });

  const active = data.filter((l) => l.status === "ativo");
  const monthly = active.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0);

  return (
    <>
      <PageHeader eyebrow={`${active.length} itens ativos · ${brl(monthly)}/mês`} title="Enxoval">
        {isSup && <NewRental />}
      </PageHeader>
      {isSup && <LinenKitAdvisor />}
      <section className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="p-4">Item</th><th className="p-4">Cliente</th><th className="p-4">Apartamento</th><th className="p-4">Qtd.</th><th className="p-4">Valor mensal (unit.)</th><th className="p-4">Desde</th><th className="p-4">Status</th>{isSup && <th />}</tr>
          </thead>
          <tbody className="divide-y">
            {data.map((l) => (
              <tr key={l.id}>
                <td className="p-4 font-medium">{l.item}</td>
                <td className="p-4">{l.companies?.name ?? "—"}</td>
                <td className="p-4">{l.apartments?.name ?? "—"}</td>
                <td className="p-4">{l.quantity}</td>
                <td className="p-4">{brl(l.unit_price)}/mês</td>
                <td className="p-4">{fmtDate(l.start_date)}{l.end_date ? ` → ${fmtDate(l.end_date)}` : ""}</td>
                <td className="p-4">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${l.status === "ativo" ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>
                    {l.status === "ativo" ? "Ativo" : "Devolvido"}
                  </span>
                </td>
                {isSup && (
                  <td className="p-4 text-right">
                    {l.status === "ativo" && <Button size="sm" variant="outline" className="rounded-full" onClick={() => finish.mutate(l.id)}>Devolvido</Button>}
                  </td>
                )}
              </tr>
            ))}
            {data.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">Nenhum enxoval registrado.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}

function NewRental() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: companies = [] } = useCompanies();
  const { data: apts = [] } = useApartments();
  const [f, setF] = useState({ item: ITEMS[0] ?? "", company_id: "", apartment_id: "", quantity: 1, unit_price: 0, start_date: isoDate(new Date()) });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("linen_rentals").insert({
        ...f,
        company_id: f.company_id || null,
        apartment_id: f.apartment_id || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["linen"] }); setOpen(false); toast.success("Enxoval registrado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const sel = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";
  const aptsOf = apts.filter((a) => !f.company_id || a.company_id === f.company_id);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button className="rounded-full"><Plus className="size-4" /> Novo aluguel</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Registrar aluguel de enxoval</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label>Item</Label>
            <Input list="linen-items" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} required />
            <datalist id="linen-items">{ITEMS.map((i) => <option key={i} value={i} />)}</datalist>
          </div>
          <div className="space-y-1.5">
            <Label>Cliente</Label>
            <select className={sel} value={f.company_id} onChange={(e) => setF({ ...f, company_id: e.target.value, apartment_id: "" })}>
              <option value="">Selecione…</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Apartamento</Label>
            <select className={sel} value={f.apartment_id} onChange={(e) => setF({ ...f, apartment_id: e.target.value })}>
              <option value="">Opcional</option>
              {aptsOf.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5"><Label>Qtd.</Label><Input type="number" min={1} value={f.quantity} onChange={(e) => setF({ ...f, quantity: +e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Valor mensal por unidade</Label><Input type="number" step="0.01" value={f.unit_price} onChange={(e) => setF({ ...f, unit_price: +e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Início</Label><Input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></div>
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={save.isPending}>Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
