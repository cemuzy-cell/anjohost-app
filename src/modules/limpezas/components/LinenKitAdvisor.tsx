import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Copy, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { useApartments } from "@/modules/limpezas/lib/app";
import { suggestLinenKit, type LinenKit } from "@/modules/limpezas/lib/linen-ai.functions";

const num = (v: string, min = 0) => Math.max(min, Math.floor(Number(v) || 0));

export function LinenKitAdvisor() {
  const suggest = useServerFn(suggestLinenKit);
  const { data: apts = [] } = useApartments();
  const [f, setF] = useState({ aptId: "", guests: "2", nights: "3", bedrooms: "1", bathrooms: "1", doubleBeds: "1", singleBeds: "0", sofaBeds: "0", details: "" });
  const [kit, setKit] = useState<LinenKit | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  function pickApt(id: string) {
    const a = apts.find((x) => x.id === id);
    setF({ ...f, aptId: id, ...(a ? { bedrooms: String(a.bedrooms), bathrooms: String(a.bathrooms) } : {}) });
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const apt = apts.find((a) => a.id === f.aptId);
      const r = await suggest({
        data: {
          guests: num(f.guests, 1),
          nights: num(f.nights, 1),
          apartmentName: apt?.name ?? "",
          bedrooms: num(f.bedrooms),
          bathrooms: num(f.bathrooms),
          doubleBeds: num(f.doubleBeds),
          singleBeds: num(f.singleBeds),
          sofaBeds: num(f.sofaBeds),
          details: f.details,
        },
      });
      setKit(r);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function copy() {
    if (!kit) return;
    const t = [...kit.itens.map((i) => `${i.quantidade}x ${i.item}`), "", `Trocas: ${kit.trocas}`].join("\n");
    navigator.clipboard.writeText(t).then(() => toast.success("Lista copiada."), () => toast.error("Não foi possível copiar."));
  }

  const sel = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";
  const field = (k: keyof typeof f, label: string, min = 0) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" min={min} max={120} value={f[k]} onChange={set(k)} />
    </div>
  );

  return (
    <section className="panel mb-6 p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="size-5 text-primary" />
        <span className="eyebrow">Sugestão de kit com IA</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Informe a estadia e a acomodação. A IA sugere os itens do enxoval e as quantidades.</p>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <form onSubmit={run} className="space-y-3">
          <div className="space-y-1.5">
            <Label>Apartamento (opcional)</Label>
            <select className={sel} value={f.aptId} onChange={(e) => pickApt(e.target.value)}>
              <option value="">Nenhum</option>
              {apts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {field("guests", "Hóspedes", 1)}
            {field("nights", "Noites", 1)}
            {field("bedrooms", "Quartos")}
            {field("bathrooms", "Banheiros")}
            {field("doubleBeds", "Camas de casal")}
            {field("singleBeds", "Camas de solteiro")}
            {field("sofaBeds", "Sofás-cama")}
          </div>
          <div className="space-y-1.5">
            <Label>Detalhes da acomodação (opcional)</Label>
            <Textarea rows={3} maxLength={1500} value={f.details} onChange={set("details")} placeholder="Ex.: perto da praia, tem berço, hóspedes com criança, sem máquina de lavar…" />
          </div>
          <Button type="submit" className="rounded-full" disabled={busy}><Sparkles className="size-4" /> {busy ? "Pensando…" : "Sugerir kit"}</Button>
        </form>

        <div>
          {!kit ? (
            <div className="grid h-full min-h-40 place-items-center rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              A sugestão aparece aqui.
            </div>
          ) : (
            <div className="rounded-2xl border bg-card p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="font-display text-lg font-bold">Kit sugerido</div>
                <Button size="sm" variant="outline" className="rounded-full" onClick={copy}><Copy className="size-4" /> Copiar lista</Button>
              </div>
              <ul className="divide-y text-sm">
                {kit.itens.map((i, n) => (
                  <li key={n} className="flex gap-3 py-2">
                    <span className="w-10 shrink-0 text-right font-display text-lg font-bold text-wine">{i.quantidade}</span>
                    <div>
                      <div className="font-medium">{i.item}</div>
                      <div className="text-xs text-muted-foreground">{i.motivo}</div>
                    </div>
                  </li>
                ))}
              </ul>
              {kit.trocas && <p className="mt-3 rounded-xl bg-secondary p-3 text-sm"><b>Trocas:</b> {kit.trocas}</p>}
              {kit.observacoes && <p className="mt-2 text-sm text-muted-foreground">{kit.observacoes}</p>}
              <p className="mt-3 text-xs text-muted-foreground">Sugestão feita por IA. Confira antes de separar o enxoval.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
