import { locale } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import type { Listing, Rate } from "../lib/db";
import { applyPricing } from "../lib/db";
import { diffDays, shortDate, WEEKDAYS_SHORT } from "../lib/dates";
import type { Selection } from "./CalendarGrid";

type Mode = "fixo" | "percentual" | "base" | "manter";
type Tri = "manter" | "aberto" | "fechado";

type Props = {
  selection: Selection | null;
  listings: Listing[];
  rates: Map<string, Rate>;
  onClose: () => void;
  onSaved: () => void;
  onNewBooking: (s: Selection) => void;
};

export function PricingPanel({ selection, listings, rates, onClose, onSaved, onNewBooking }: Props) {
  const listing = listings.find((l) => l.id === selection?.listingId);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<Mode>("fixo");
  const [price, setPrice] = useState("");
  const [percent, setPercent] = useState("");
  const [minStay, setMinStay] = useState("");
  const [status, setStatus] = useState<Tri>("manter");
  const [weekdays, setWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [allListings, setAllListings] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selection || !listing) return;
    setFrom(selection.from);
    setTo(selection.to);
    const r = rates.get(`${listing.id}|${selection.from}`);
    setMode("fixo");
    setPrice(String(Math.round(r?.price ?? listing.base_price)));
    setPercent("");
    setMinStay("");
    setStatus("manter");
    setWeekdays([0, 1, 2, 3, 4, 5, 6]);
    setAllListings(false);
  }, [selection, listing, rates]);

  if (!selection || !listing) return null;
  const nights = from && to ? diffDays(from, to) + 1 : 0;

  async function save() {
    if (!listing) return;
    if (to < from) { toast.error("A data final precisa ser igual ou depois da inicial."); return; }
    if (mode === "fixo" && !(Number(price) >= 0 && price !== "")) { toast.error("Informe o preço da diária."); return; }
    if (mode === "percentual" && (percent === "" || Number.isNaN(Number(percent))))
      { toast.error("Informe o percentual (ex.: 10 ou -15)."); return; }
    setBusy(true);
    try {
      const n = await applyPricing(
        {
          listingIds: allListings ? listings.map((l) => l.id) : [listing.id],
          from,
          to,
          weekdays,
          mode,
          price: mode === "fixo" ? Number(price) : undefined,
          percent: mode === "percentual" ? Number(percent) : undefined,
          minStay: minStay === "" ? undefined : Math.max(1, Number(minStay)),
          closed: status === "manter" ? undefined : status === "fechado",
        },
        rates,
        listings,
      );
      toast.success(`${n} diária(s) atualizada(s)`);
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-xl">Precificar</SheetTitle>
          <SheetDescription>
            {listing.name} · {shortDate(from || selection.from)} a {shortDate(to || selection.to)} ({nights} dia{nights === 1 ? "" : "s"})
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-5 px-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>De</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Até (inclusive)</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Preço da diária</Label>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-secondary p-1 text-sm">
              {([
                ["fixo", "Valor fixo"],
                ["percentual", "Ajuste %"],
                ["base", "Preço base"],
                ["manter", "Manter"],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMode(k)}
                  className={"rounded-lg px-2 py-1.5 font-medium " + (mode === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === "fixo" && (
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                <Input className="pl-9" inputMode="decimal" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
            )}
            {mode === "percentual" && (
              <div className="relative">
                <Input inputMode="decimal" type="number" placeholder="ex.: 15 para +15%, -10 para -10%" value={percent} onChange={(e) => setPercent(e.target.value)} />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
            )}
            {mode === "manter" && (
              <p className="text-sm text-muted-foreground">O preço não muda. Use para alterar só a estadia mínima ou abrir/fechar datas.</p>
            )}
            {mode === "base" && (
              <p className="text-sm text-muted-foreground">
                Volta ao preço base do imóvel (R$ {Number(listing.base_price).toLocaleString(locale())}).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Estadia mínima (noites)</Label>
            <Input type="number" min={1} placeholder={`manter (padrão do imóvel: ${listing.min_stay})`} value={minStay} onChange={(e) => setMinStay(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Disponibilidade</Label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1 text-sm">
              {([
                ["manter", "Manter"],
                ["aberto", "Abrir"],
                ["fechado", "Fechar"],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStatus(k)}
                  className={"rounded-lg px-2 py-1.5 font-medium " + (status === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Dias da semana</Label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS_SHORT.map((w, i) => {
                const on = weekdays.includes(i);
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== i) : [...weekdays, i])}
                    className={"rounded-full border px-3 py-1 text-xs font-medium " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>

          {listings.length > 1 && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allListings} onCheckedChange={(v) => setAllListings(v === true)} />
              Aplicar em todos os {listings.length} imóveis
            </label>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={save} disabled={busy}>
              {busy ? "Salvando…" : "Salvar preços"}
            </Button>
            <Button variant="outline" onClick={() => onNewBooking({ listingId: listing.id, from, to })}>
              Criar reserva nessas datas
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Quando a conexão com a Channex estiver ativa, estes preços vão para Airbnb, Booking e Decolar automaticamente.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
