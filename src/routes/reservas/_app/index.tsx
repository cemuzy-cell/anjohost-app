import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, CloudDownload, CloudUpload, Plus, RefreshCw, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CalendarGrid, type Selection } from "@/modules/reservas/components/CalendarGrid";
import { PricingPanel } from "@/modules/reservas/components/PricingPanel";
import { BookingDialog, type BookingDraft } from "@/modules/reservas/components/BookingDialog";
import { ListingDialog } from "@/modules/reservas/components/ListingDialog";
import { CHANNELS, db, loadListings, loadWindow, type Booking, type Listing, type Rate } from "@/modules/reservas/lib/db";
import { channexFullSync, channexProcessQueue, channexPullBookings } from "@/modules/reservas/lib/channex.functions";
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
  const [sync, setSync] = useState<{ pending: number; errors: number; last: string | null; busy: string | null }>({
    pending: 0,
    errors: 0,
    last: null,
    busy: null,
  });
  const connected = listings.some((l) => l.channex_rate_plan_id);
  const [confirmFull, setConfirmFull] = useState(false);

  const loadSync = useCallback(async () => {
    const [p, e, l] = await Promise.all([
      db.from("ch_sync_queue").select("id", { count: "exact", head: true }).eq("status", "pendente"),
      db.from("ch_sync_queue").select("id", { count: "exact", head: true }).eq("status", "erro"),
      db.from("ch_sync_log").select("created_at,kind,error,warnings").order("created_at", { ascending: false }).limit(1),
    ]);
    const last = (l.data?.[0] as { created_at: string } | undefined)?.created_at ?? null;
    setSync((s) => ({ ...s, pending: p.count ?? 0, errors: e.count ?? 0, last }));
  }, []);

  async function runSync(kind: "push" | "full" | "pull", silent = false) {
    setSync((s) => ({ ...s, busy: kind }));
    try {
      const r =
        kind === "push" ? await channexProcessQueue() : kind === "full" ? await channexFullSync() : await channexPullBookings({ data: { reimportar: true } });
      if (!r.ok) throw new Error(r.error);
      const res = r.result as Record<string, number | string | null>;
      if (!silent) {
        if (kind === "pull") toast.success(`${res["saved"] ?? 0} reserva(s) recebida(s)${res["conflicts"] ? ` · ${res["conflicts"]} com conflito` : ""}`);
        else if (kind === "full") toast.success(`Sincronização completa enviada (${res["listings"]} imóvel/is)`);
        else toast.success(res["sent"] ? "Alterações enviadas à Channex" : "Nada pendente");
        if (res["warnings"]) toast.warning(`A Channex devolveu avisos: ${String(res["warnings"]).slice(0, 180)}`);
      }
      if (kind === "pull" && res["saved"]) await reload();
      if (kind === "pull" && res["pendentes"]) setTimeout(() => void runSync("push", true), 500);
    } catch (e) {
      if (!silent) toast.error(e instanceof Error ? e.message : "Falha na sincronização.");
    } finally {
      setSync((s) => ({ ...s, busy: null }));
      void loadSync();
    }
  }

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

  // ao abrir: busca reservas novas dos canais (1 chamada para todos os imoveis)
  const pulledOnce = useMemo(() => ({ done: false }), []);
  useEffect(() => {
    void loadSync();
    if (connected && !pulledOnce.done) {
      pulledOnce.done = true;
      void runSync("pull", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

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

      {connected && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
          <div className="text-sm">
            <span className="font-semibold text-foreground">Channex</span>
            <span className="ml-2 text-muted-foreground">
              {sync.pending ? `${sync.pending} alteração(ões) na fila` : "tudo enviado"}
              {sync.errors ? ` · ${sync.errors} com erro` : ""}
              {sync.last ? ` · último envio ${new Date(sync.last).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={!!sync.busy} onClick={() => void runSync("pull")}>
              <CloudDownload className="h-4 w-4" /> {sync.busy === "pull" ? "Buscando…" : "Buscar reservas"}
            </Button>
            <Button size="sm" variant="outline" disabled={!!sync.busy} onClick={() => void runSync("push")}>
              <CloudUpload className="h-4 w-4" /> {sync.busy === "push" ? "Enviando…" : "Enviar pendentes"}
            </Button>
            <Button size="sm" variant={confirmFull ? "default" : "ghost"} disabled={!!sync.busy} onClick={() => {
              if (!confirmFull) { setConfirmFull(true); setTimeout(() => setConfirmFull(false), 6000); return; }
              setConfirmFull(false);
              void runSync("full");
            }} title="Envia 500 dias de preços e disponibilidade de todos os imóveis. Use no máximo 1 vez por dia.">
              {sync.busy === "full" ? "Sincronizando…" : confirmFull ? "Confirmar: enviar 500 dias" : "Sincronização completa"}
            </Button>
          </div>
        </section>
      )}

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
        onSaved={() => {
          void reload();
          setTimeout(() => void loadSync(), 4000);
        }}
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
