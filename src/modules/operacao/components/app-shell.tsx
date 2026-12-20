import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarCheck,
  Repeat2,
  Users,
  LogOut,
  Plus,
  Hourglass,
  HardHat,
  KeyRound,
  BarChart3,
} from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { meQuery } from "@/modules/operacao/lib/data";
import {
  PRESENCE_HEARTBEAT_MS,
  ROLE_LABEL,
  SHIFTS,
  WORK_PERIODS,
  currentShift,
  isManager,
  needsDailyShift,
  shiftHoursLabel,
  workHoursLabel,
  workPeriodLabel,
  type ShiftKind,
} from "@/modules/operacao/lib/constants";
import { SuhLogo, AppWordmark } from "@/modules/operacao/components/brand";
import { ShiftBadge } from "@/modules/operacao/components/badges";
import { SameDayAlert } from "@/modules/operacao/components/same-day-alert";
import { DailyShiftPicker, useTodayShifts } from "@/modules/operacao/components/daily-shift";
import { ChangePasswordDialog } from "@/modules/operacao/components/change-password-dialog";
import { Button } from "@/modules/operacao/components/ui/button";
import { cn } from "@/modules/operacao/lib/utils";

const nav = [
  { to: "/operacao/painel", label: "Painel", icon: LayoutDashboard, mobile: true },
  { to: "/operacao/demandas", label: "Demandas", icon: ClipboardList, mobile: true },
  { to: "/operacao/checkins", label: "Check-ins", icon: CalendarCheck, mobile: true },
  { to: "/operacao/repasse", label: "Repasse", icon: Repeat2, mobile: true },
  { to: "/operacao/prestadores", label: "Prestadores", icon: HardHat, mobile: true },
  // On phones, Relatórios opens from the Painel to keep the bottom bar readable.
  { to: "/operacao/relatorios", label: "Relatórios", icon: BarChart3, mobile: false },
] as const;

/** Marks the signed-in user as active while the app is open and visible. */
function useLastSeenHeartbeat(userId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let first = true;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      // The query builder only runs when awaited/then-ed.
      supabase.rpc("touch_last_seen").then(({ error }) => {
        if (error) console.warn("last seen", error.message);
        else if (first) {
          first = false;
          qc.invalidateQueries({ queryKey: ["team"] });
        }
      });
    };
    ping();
    const t = setInterval(ping, PRESENCE_HEARTBEAT_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [userId, qc]);
}

export function useCurrentShift() {
  const [shift, setShift] = useState<ShiftKind>("day");
  useEffect(() => {
    setShift(currentShift());
    const t = setInterval(() => setShift(currentShift()), 60_000);
    return () => clearInterval(t);
  }, []);
  return shift;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useQuery(meQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const shift = useCurrentShift();
  const { today, data: todayShifts, isLoading: shiftsLoading } = useTodayShifts();
  const [changingShift, setChangingShift] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  useLastSeenHeartbeat(me?.role ? me.id : null);


  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/operacao/auth", replace: true });
  }

  if (isLoading || (me?.role && shiftsLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <SuhLogo className="h-10 animate-pulse" />
      </div>
    );
  }

  if (!me?.role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background bg-gradient-hero px-4">
        <div className="max-w-md rounded-2xl border bg-card p-8 text-center shadow-card">
          <Hourglass className="mx-auto size-10 text-primary" />
          <h1 className="mt-4 text-2xl font-bold">Aguardando liberação</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sua conta ({me?.email}) foi criada. Peça ao Master da SuhCasa para liberar seu acesso
            como Operador ou Supervisor.
          </p>
          <Button variant="outline" className="mt-6" onClick={signOut}>
            <LogOut /> Sair
          </Button>
        </div>
      </div>
    );
  }

  const displayName = me.profile?.full_name || me.email;
  const firstName = displayName.split(" ")[0] ?? "";
  const myPeriod = todayShifts?.find((s) => s.user_id === me.id)?.period ?? null;
  const declares = needsDailyShift(me.role);

  if (declares && (!myPeriod || changingShift)) {
    return (
      <DailyShiftPicker
        userId={me.id}
        today={today}
        firstName={firstName}
        current={myPeriod}
        onDone={myPeriod ? () => setChangingShift(false) : undefined}
        onSignOut={myPeriod ? undefined : signOut}
      />
    );
  }

  const items = isManager(me.role) ? [...nav, { to: "/operacao/equipe", label: "Equipe", icon: Users, mobile: true } as const] : nav;
  const fixedHours = me.workStart != null ? workHoursLabel(me.workStart, me.workEnd) : null;
  const hoursLine =
    declares && myPeriod
      ? [workPeriodLabel(myPeriod), fixedHours].filter(Boolean).join(" · ")
      : (fixedHours ?? `${SHIFTS.day.label} · ${shiftHoursLabel("day")}`);

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="hidden border-r border-sidebar-border bg-sidebar lg:flex lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-6">
          <SuhLogo className="h-8" />
          <AppWordmark />
        </div>
        <div className="px-4">
          <Button asChild variant="brand" className="w-full">
            <Link to="/operacao/demandas/nova">
              <Plus /> Nova demanda
            </Link>
          </Button>
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1 px-3">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{
                className: "bg-sidebar-accent text-sidebar-accent-foreground [&>svg]:text-primary",
              }}
            >
              <item.icon className="size-4" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <ShiftBadge shift={shift} withHours />
          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{displayName}</div>
              <div className="text-xs text-primary">{ROLE_LABEL[me.role]}</div>
              <div className="text-xs text-muted-foreground">{hoursLine}</div>
              {declares ? (
                <button
                  type="button"
                  onClick={() => setChangingShift(true)}
                  className="mt-1 block text-xs font-medium text-primary underline-offset-2 hover:underline"
                >
                  Trocar turno de hoje
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setChangingPassword(true)}
                className="mt-1 block text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                Trocar minha senha
              </button>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair">
              <LogOut />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2.5">
            <SuhLogo className="h-7" />
            <AppWordmark />
          </div>
          <div className="flex items-center gap-2">
            {declares && myPeriod ? (
              <button
                type="button"
                onClick={() => setChangingShift(true)}
                className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary"
                aria-label="Trocar turno de hoje"
              >
                {WORK_PERIODS[myPeriod].label}
              </button>
            ) : (
              <ShiftBadge shift={shift} />
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setChangingPassword(true)}
              aria-label="Trocar minha senha"
            >
              <KeyRound />
            </Button>
            <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair">
              <LogOut />
            </Button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} email={me.email} />
        <SameDayAlert userId={me.id} />
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-sidebar/95 backdrop-blur lg:hidden">
        {items.filter((item) => item.mobile).map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
            )}
            activeProps={{ className: "text-primary" }}
          >
            <item.icon className="size-5" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
