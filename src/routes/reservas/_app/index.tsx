import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RefreshCw, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CalendarGrid, type Selection } from "@/modules/reservas/components/CalendarGrid";
import { PricingPanel } from "@/modules/reservas/components/PricingPanel";
import { BookingDialog, type BookingDraft } from "@/modules/reservas/components/BookingDialog";
import { ListingDialog } from "@/modules/reservas/components/ListingDialog";
import { CHANNELS, loadListings, loadWindow, type Booking, type Listing, type Rate } from "@/modules/reservas/lib/db";
import { addDays, brl, monthTitle, range, todayKey } from "@/modules/reservas/lib/dates";

export const Route = createFileRoute("/reservas/_app/")({
  head: () => ({ meta: [{ title: "Reservas · Anjo Host" }] }),
  component: ReservasPage,
});

const SPANS = [14, 30, 60] as const;

function ReservasPage() {
  const [start, setStart] = useState(() => addDays(todayKey(), -2));
  const [span, setSpan] = useState<(typeof SPANS)[number]>(30);
  const [listings, setListings] = useState<Listing[]>([]);
  const [rates, setRates] = useState<Map<string, Rate>>(new Map());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [bookingDraft, setBookingDraft] = useState<BookingDraft | null>(null);
  const [listingDraft, setListingDraft] = useState<Partial<Listing> | null>(null);

  const days = useMemo(() => range(start, span), [start, span]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [ls, w] = await Promise.all([loadListings(), loadWindow(start, span)]);
      setListings(ls);
      setRates(new Map(w.rates.map((r) => [`${r.listing_id}|${r.date}`, r])));
      setBookings(w.bookings);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar o calendário.");
    } finally {
      setLoading(false);
    }
  }, [start, span]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // indicadores do periodo visivel
  const stats = useMemo(() => {
    const end = addDays(start, span);
    let booked = 0;
    let revenue = 0;
    for (const b of bookings) {
      const from = b.check_in > start ? b.check_in : start;
      const to = b.check_out < end ? b.check_out : end;
      const n = Math.max(0, (Date.parse(to) - Date.parse(from)) / 86_400_000);
      booked += n;
      const total = (Date.parse(b.check_out) - Date.parse(b.check_in)) / 86_400_000;
      if (b.total && total > 0) revenue += (b.total * n) / total;
    }
    const available = listings.length * span;
    return {
      occupancy: available ? Math.round((booked / available) * 100) : 0,
      adr: booked ? revenue / booked : 0,
      revenue,
    };
  }, [bookings, listings, start, span]);

  const openSelection = useCallback((s: Selection) => setSelection(s), []);

  return (
    <div className="mx-auto max-w-[1600px] space-y-5 px-4 py-6 md:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B8893B]">Reservas</p>
          <h1 className="font-display text-3xl font-semibold capitalize text-foreground">{monthTitle(addDays(start, 2))}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Arraste sobre os dias de um imóvel para precificar. Clique numa reserva para abrir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-border bg-card">
            <Button variant="ghost" size="icon" onClick={() => setStart(addDays(start, -Math.round(span / 2)))} aria-label="Voltar">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setStart(addDays(todayKey(), -2))}>
              Hoje
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setStart(addDays(start, Math.round(span / 2)))} aria-label="Avançar">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex rounded-xl border border-border bg-card p-0.5">
            {SPANS.map((s) => (
              <button
                key={s}
                onClick={() => setSpan(s)}
                className={"rounded-lg px-3 py-1.5 text-sm font-medium " + (span === s ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              >
                {s} dias
              </button>
            ))}
          </div>
          <Button variant="outline" size="icon" onClick={() => void reload()} aria-label="Atualizar">
            <RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />
          </Button>
          <Button variant="outline" onClick={() => setListingDraft({ base_price: 300, min_stay: 2 })}>
            <Plus className="h-4 w-4" /> Novo imóvel
          </Button>
          <Button
            disabled={!listings.length}
            onClick={() => {
              const first = listings[0];
              if (first) setBookingDraft({ listing_id: first.id, check_in: todayKey(), check_out: addDays(todayKey(), 2), channel: "direto" });
            }}
          >
            <CalendarDays className="h-4 w-4" /> Nova reserva
          </Button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ["Ocupação no período", `${stats.occupancy}%`],
          ["Diária média", brl(stats.adr)],
          ["Receita no período", brl(stats.revenue)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className="font-display text-2xl font-semibold text-foreground">{v}</p>
          </div>
        ))}
      </section>

      <CalendarGrid
        listings={listings}
        days={days}
        rates={rates}
        bookings={bookings}
        onSelect={openSelection}
        onBookingClick={(b) => setBookingDraft({ ...b })}
        onListingClick={(l) => setListingDraft(l)}
      />

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Tag className="h-3.5 w-3.5" /> verde = preço ajustado · cinza = preço base</span>
        {Object.entries(CHANNELS).map(([k, c]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={"inline-block h-3 w-3 rounded " + c.className} /> {c.label}
          </span>
        ))}
      </footer>

      <PricingPanel
        selection={selection}
        listings={listings}
        rates={rates}
        onClose={() => setSelection(null)}
        onSaved={() => void reload()}
        onNewBooking={(s) => {
          setSelection(null);
          setBookingDraft({ listing_id: s.listingId, check_in: s.from, check_out: addDays(s.to, 1), channel: "direto" });
        }}
      />
      <BookingDialog draft={bookingDraft} listings={listings} rates={rates} onClose={() => setBookingDraft(null)} onSaved={() => void reload()} />
      <ListingDialog listing={listingDraft} onClose={() => setListingDraft(null)} onSaved={() => void reload()} />
    </div>
  );
}
