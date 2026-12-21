import { locale } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import type { Booking, Listing, Rate } from "../lib/db";
import { channelInfo } from "../lib/db";
import { addDays, dayNumber, diffDays, isFirstOfMonth, shortDate, todayKey, weekday, WEEKDAYS_SHORT } from "../lib/dates";

export const CELL_W = 68;
const ROW_H = 56;
const NAME_W = 200;

export type Selection = { listingId: string; from: string; to: string };

type Props = {
  listings: Listing[];
  days: string[];
  rates: Map<string, Rate>;
  bookings: Booking[];
  onSelect: (s: Selection) => void;
  onBookingClick: (b: Booking) => void;
  onListingClick: (l: Listing) => void;
};

export function CalendarGrid({ listings, days, rates, bookings, onSelect, onBookingClick, onListingClick }: Props) {
  const [drag, setDrag] = useState<{ listingId: string; a: number; b: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const today = todayKey();
  const start = days[0] ?? todayKey();
  const end = addDays(days[days.length - 1] ?? start, 1);

  useEffect(() => {
    function up() {
      const d = dragRef.current;
      if (!d) return;
      const lo = Math.min(d.a, d.b);
      const hi = Math.max(d.a, d.b);
      setDrag(null);
      const from = days[lo];
      const to = days[hi];
      if (from && to) onSelect({ listingId: d.listingId, from, to });
    }
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, [days, onSelect]);

  const inDrag = (listingId: string, i: number) =>
    drag && drag.listingId === listingId && i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b);

  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card select-none">
      <div style={{ width: NAME_W + days.length * CELL_W }}>
        {/* cabecalho de dias */}
        <div className="sticky top-0 z-20 flex border-b border-border bg-card">
          <div
            className="sticky left-0 z-30 flex items-end border-r border-border bg-card px-3 pb-2 text-xs font-medium text-muted-foreground"
            style={{ width: NAME_W, minWidth: NAME_W }}
          >
            Imóveis
          </div>
          {days.map((d) => {
            const wd = weekday(d);
            const weekend = wd === 0 || wd === 6;
            return (
              <div
                key={d}
                className={
                  "flex flex-col items-center justify-end border-r border-border/60 py-1.5 text-center " +
                  (weekend ? "bg-secondary/60 " : "") +
                  (isFirstOfMonth(d) ? "border-l-2 border-l-[#B8893B] " : "")
                }
                style={{ width: CELL_W, minWidth: CELL_W }}
              >
                {isFirstOfMonth(d) && <span className="text-[10px] font-semibold uppercase text-[#B8893B]">{shortDate(d).split(" ")[1]}</span>}
                <span className="text-[10px] uppercase text-muted-foreground">{WEEKDAYS_SHORT[wd]}</span>
                <span
                  className={
                    "mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-sm font-semibold " +
                    (d === today ? "bg-primary text-primary-foreground" : "text-foreground")
                  }
                >
                  {dayNumber(d)}
                </span>
              </div>
            );
          })}
        </div>

        {listings.length === 0 && (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            Nenhum imóvel cadastrado. Use “Novo imóvel” para começar.
          </div>
        )}

        {listings.map((l) => {
          const rowBookings = bookings.filter((b) => b.listing_id === l.id && b.check_in < end && b.check_out > start);
          return (
            <div key={l.id} className="relative flex border-b border-border/70" style={{ height: ROW_H }}>
              <button
                type="button"
                onClick={() => onListingClick(l)}
                className="sticky left-0 z-10 flex flex-col justify-center border-r border-border bg-card px-3 text-left hover:bg-secondary/50"
                style={{ width: NAME_W, minWidth: NAME_W }}
                title="Editar imóvel"
              >
                <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                  {l.channex_rate_plan_id && <span className="h-2 w-2 shrink-0 rounded-full bg-[#4F7A73]" title="Conectado à Channex" />}
                  <span className="truncate">{l.short_name || l.name}</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  base R$ {Number(l.base_price).toLocaleString(locale())} · mín {l.min_stay}n
                </span>
              </button>

              {days.map((d, i) => {
                const r = rates.get(`${l.id}|${d}`);
                const price = r?.price ?? l.base_price;
                const custom = r?.price != null;
                const minStay = r?.min_stay ?? l.min_stay;
                const closed = r?.closed ?? false;
                const wd = weekday(d);
                return (
                  <div
                    key={d}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      setDrag({ listingId: l.id, a: i, b: i });
                    }}
                    onMouseEnter={() => {
                      if (drag && drag.listingId === l.id) setDrag({ ...drag, b: i });
                    }}
                    className={
                      "relative flex cursor-pointer flex-col items-center justify-center border-r border-border/50 text-center transition-colors " +
                      (wd === 0 || wd === 6 ? "bg-secondary/40 " : "") +
                      (closed ? "bg-[repeating-linear-gradient(135deg,transparent,transparent_5px,rgb(106_98_89/0.12)_5px,rgb(106_98_89/0.12)_10px)] " : "") +
                      (inDrag(l.id, i) ? "!bg-[#D3A85B]/30 " : "hover:bg-[#D3A85B]/10 ")
                    }
                    style={{ width: CELL_W, minWidth: CELL_W }}
                  >
                    {closed ? (
                      <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <>
                        <span className={"text-[12px] font-semibold " + (custom ? "text-[#1E3D3A]" : "text-muted-foreground")}>
                          {Math.round(price).toLocaleString(locale())}
                        </span>
                        {minStay > 1 && <span className="text-[10px] text-muted-foreground">mín {minStay}</span>}
                      </>
                    )}
                  </div>
                );
              })}

              {/* barras de reserva: comecam no meio do dia de entrada e terminam no meio do dia de saida */}
              {rowBookings.map((b) => {
                const startIdx = diffDays(start, b.check_in);
                const endIdx = diffDays(start, b.check_out);
                const left = NAME_W + Math.max(startIdx * CELL_W + CELL_W / 2, 0);
                const right = NAME_W + Math.min(endIdx * CELL_W + CELL_W / 2, days.length * CELL_W);
                const ch = channelInfo(b.channel);
                const nights = diffDays(b.check_in, b.check_out);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => onBookingClick(b)}
                    className={
                      "absolute top-2 z-[5] flex h-[40px] items-center gap-1 overflow-hidden rounded-lg px-2 text-left text-xs shadow-sm ring-1 ring-black/5 hover:brightness-110 " +
                      ch.className +
                      (b.status === "pendente" ? " opacity-70 outline-dashed outline-1" : "")
                    }
                    style={{ left: left + 2, width: Math.max(right - left - 4, 18) }}
                    title={`${b.guest_name} · ${ch.label} · ${nights} noite(s)`}
                  >
                    <span className="truncate font-semibold">{b.guest_name}</span>
                    <span className="shrink-0 opacity-80">· {nights}n</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
