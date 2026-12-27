import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BedDouble, ChevronLeft, ChevronRight, Coffee, PlugZap, ReceiptText, Settings2, Sparkles, Wallet } from "lucide-react";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import { locale } from "@/lib/i18n";

const ABAS = [
  { to: "/hotel", label: "Mapa e recepção", icon: BedDouble, exato: true },
  { to: "/hotel/cafe", label: "Café da manhã", icon: Coffee },
  { to: "/hotel/contas", label: "Contas", icon: ReceiptText },
  { to: "/hotel/governanca", label: "Governança", icon: Sparkles },
  { to: "/hotel/financeiro", label: "Financeiro", icon: Wallet },
  { to: "/hotel/canais", label: "Canais", icon: PlugZap },
  { to: "/hotel/configurar", label: "Quartos e ajustes", icon: Settings2 },
] as const;

export function HotelNav() {
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "") || "/";
  return (
    <div className="sticky top-14 z-30 border-b border-border bg-background/95 backdrop-blur print:hidden">
      <nav className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 sm:px-6">
        {ABAS.map((a) => {
          const ativo = "exato" in a ? path === a.to : path.startsWith(a.to);
          return (
            <Link
              key={a.to}
              to={a.to}
              className={
                "relative flex shrink-0 items-center gap-1.5 py-3 text-sm transition " +
                (ativo ? "font-semibold text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#B8893B]" : "text-muted-foreground hover:text-foreground")
              }
            >
              <a.icon className="h-4 w-4" /> {a.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function Pagina({ titulo, sub, acoes, children }: { titulo: string; sub?: ReactNode; acoes?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-tight tracking-tight text-foreground">{titulo}</h1>
          {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
      {children}
    </main>
  );
}

export function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode }) {
  return (
    <div className="border-l border-border pl-4 first:border-l-0 first:pl-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{rotulo}</p>
      <p className="mt-1 font-display text-3xl font-medium tabular-nums text-foreground">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

export function Painel({ titulo, acao, children, className = "" }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={"rounded-xl border border-border bg-card " + className}>
      {(titulo || acao) && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

export function dataLonga(k: string): string {
  const [y, m, d] = k.split("-").map(Number);
  const s = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y!, m! - 1, d!)));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const dataCurta = (k: string) => k.split("-").reverse().slice(0, 2).join("/");

export function SeletorDia({ dia, onChange }: { dia: string; onChange: (d: string) => void }) {
  const hoje = todayKey();
  return (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
      <button onClick={() => onChange(addDays(dia, -1))} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary" aria-label="Dia anterior"><ChevronLeft className="h-4 w-4" /></button>
      <input type="date" value={dia} onChange={(e) => e.target.value && onChange(e.target.value)} className="h-8 rounded-md bg-transparent px-2 text-sm outline-none" />
      <button onClick={() => onChange(addDays(dia, 1))} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary" aria-label="Próximo dia"><ChevronRight className="h-4 w-4" /></button>
      {dia !== hoje && <button onClick={() => onChange(hoje)} className="h-8 rounded-md px-2.5 text-xs font-semibold text-primary hover:bg-secondary">Hoje</button>}
    </div>
  );
}

export const CANAIS: Record<string, string> = {
  balcao: "Balcão", booking: "Booking", airbnb: "Airbnb", hostelworld: "Hostelworld", expedia: "Expedia", decolar: "Decolar", site: "Site / direto", whatsapp: "WhatsApp", outro: "Outro",
};
