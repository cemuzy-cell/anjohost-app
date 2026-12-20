import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sun, Sunset, Clock, LogOut } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { dailyShiftsQuery } from "@/modules/operacao/lib/data";
import { localDateKey } from "@/modules/operacao/lib/checkin-rules";
import { WORK_PERIODS, WORK_PERIOD_ORDER, type WorkPeriod } from "@/modules/operacao/lib/constants";
import { BrandLogo } from "@/modules/operacao/components/brand";
import { Button } from "@/modules/operacao/components/ui/button";

const ICON = { manha: Sun, tarde: Sunset, hibrido: Clock } as const;
const hh = (h: number) => `${String(h).padStart(2, "0")}h`;

/** Today's date in Rio time, refreshed every minute so the app rolls over at midnight. */
export function useTodayKey() {
  const [key, setKey] = useState(() => localDateKey(new Date()));
  useEffect(() => {
    const t = setInterval(() => setKey(localDateKey(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);
  return key;
}

export function useTodayShifts() {
  const today = useTodayKey();
  const query = useQuery(dailyShiftsQuery(today));
  return { today, ...query };
}

export function useSetDailyShift(userId: string, today: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (period: WorkPeriod) => {
      const { error } = await supabase
        .from("daily_shifts")
        .upsert({ user_id: userId, work_date: today, period }, { onConflict: "user_id,work_date" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["daily_shifts"] }),
    onError: () => toast.error("Não foi possível salvar o turno. Tente de novo."),
  });
}

/** Full-screen choice shown to operators/interns until they declare today's shift. */
export function DailyShiftPicker({
  userId,
  today,
  firstName,
  current,
  onDone,
  onSignOut,
}: {
  userId: string;
  today: string;
  firstName: string;
  current?: WorkPeriod | null | undefined;
  onDone?: (() => void) | undefined;
  onSignOut?: (() => void) | undefined;
}) {
  const save = useSetDailyShift(userId, today);
  const [d, m] = [today.slice(8, 10), today.slice(5, 7)];

  return (
    <div className="flex min-h-screen items-center justify-center bg-background bg-gradient-hero px-4">
      <div className="w-full max-w-lg animate-rise rounded-2xl border bg-card p-6 shadow-card md:p-8">
        <BrandLogo className="h-9" />
        <h1 className="mt-6 text-2xl font-bold">
          {firstName ? `${firstName}, qual` : "Qual"} é o seu turno hoje?
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hoje, {d}/{m}. Você escolhe uma vez por dia.
        </p>
        <div className="mt-6 grid gap-3">
          {WORK_PERIOD_ORDER.map((p) => {
            const w = WORK_PERIODS[p];
            const Icon = ICON[p];
            const active = current === p;
            return (
              <button
                key={p}
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate(p, { onSuccess: () => onDone?.() })}
                className={`flex items-center gap-4 rounded-xl border p-4 text-left transition-colors hover:border-primary/60 hover:bg-surface-raised disabled:opacity-60 ${
                  active ? "border-primary bg-primary/10" : "bg-background"
                }`}
              >
                <Icon className="size-6 text-primary" />
                <span className="flex-1">
                  <span className="block font-display text-lg font-semibold">{w.label}</span>
                  <span className="text-sm text-muted-foreground">
                    {hh(w.start)} às {hh(w.end)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex justify-between gap-2">
          {onSignOut ? (
            <Button variant="ghost" size="sm" onClick={onSignOut}>
              <LogOut /> Sair
            </Button>
          ) : (
            <span />
          )}
          {current && onDone ? (
            <Button variant="outline" size="sm" onClick={onDone}>
              Manter {WORK_PERIODS[current].label}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
