import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { endOfDay, format, startOfDay } from "date-fns";
import { BellRing, Home, Users } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import type { Checkin } from "@/modules/operacao/lib/data";
import { isSameDayBooking } from "@/modules/operacao/lib/checkin-rules";
import { Button } from "@/modules/operacao/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/modules/operacao/components/ui/dialog";

const ackKey = (userId: string) => `suh-sameday-ack:${userId}`;

function readAcks(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(ackKey(userId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    // Browsers may block sound until the user interacts with the page.
  }
}

/** Big alert whenever a Guesty reservation is booked for a check-in today. */
export function SameDayAlert({ userId }: { userId: string }) {
  const [acks, setAcks] = useState<string[] | null>(null);
  useEffect(() => setAcks(readAcks(userId)), [userId]);

  const { data = [] } = useQuery({
    queryKey: ["checkins", "same-day-alert"],
    queryFn: async (): Promise<Checkin[]> => {
      const now = new Date();
      const { data, error } = await supabase
        .from("checkins")
        .select("*")
        .eq("source", "guesty")
        .neq("status", "cancelado")
        .gte("checkin_at", startOfDay(now).toISOString())
        .lte("checkin_at", endOfDay(now).toISOString())
        .gte("booked_at", startOfDay(now).toISOString())
        .order("checkin_at");
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: true,
  });

  const pending = useMemo(
    () =>
      acks === null
        ? []
        : data.filter((c) => isSameDayBooking(c.booked_at, c.checkin_at) && !acks.includes(c.id)),
    [data, acks],
  );

  const announced = useRef(new Set<string>());
  useEffect(() => {
    const fresh = pending.filter((c) => !announced.current.has(c.id));
    if (fresh.length === 0) return;
    fresh.forEach((c) => announced.current.add(c.id));
    beep();
  }, [pending]);

  function acknowledge() {
    const next = [...(acks ?? []), ...pending.map((c) => c.id)].slice(-300);
    window.localStorage.setItem(ackKey(userId), JSON.stringify(next));
    setAcks(next);
  }

  return (
    <Dialog open={pending.length > 0} onOpenChange={(o) => (!o ? acknowledge() : undefined)}>
      <DialogContent className="max-w-xl border-2 border-priority-urgent">
        <DialogHeader>
          <div className="mx-auto mb-2 flex size-16 animate-pulse items-center justify-center rounded-full bg-priority-urgent/20">
            <BellRing className="size-9 text-priority-urgent" />
          </div>
          <DialogTitle className="text-center text-3xl font-bold uppercase">
            {pending.length === 1 ? "Nova reserva para hoje!" : `${pending.length} novas reservas para hoje!`}
          </DialogTitle>
          <DialogDescription className="text-center text-base">
            Reserva feita hoje com check-in hoje. Prepare o imóvel e a chegada.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto">
          {pending.map((c) => (
            <div key={c.id} className="flex items-center gap-4 rounded-xl border bg-card p-4">
              <div className="font-display text-3xl font-bold text-primary">
                {format(new Date(c.checkin_at), "HH:mm")}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-lg font-semibold">{c.guest_name}</div>
                <div className="mt-0.5 flex flex-wrap gap-3 text-sm text-muted-foreground">
                  {c.property ? (
                    <span className="inline-flex items-center gap-1">
                      <Home className="size-4" /> {c.property}
                    </span>
                  ) : null}
                  {c.guests_count ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-4" /> {c.guests_count}
                    </span>
                  ) : null}
                  {c.channel ? <span>{c.channel}</span> : null}
                  {c.confirmation_code ? <span>{c.confirmation_code}</span> : null}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline" className="h-12 flex-1" onClick={acknowledge}>
            <Link to="/operacao/checkins">Ver check-ins</Link>
          </Button>
          <Button variant="brand" className="h-12 flex-1 text-base" onClick={acknowledge}>
            Ciente
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
