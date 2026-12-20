import { Link, useRouterState } from "@tanstack/react-router";
import { Bot, CalendarDays, ClipboardList, Home, MessageSquare, Settings2, Star, Users, BookOpen } from "lucide-react";
import type { ReactNode } from "react";

const ABAS = [
  { to: "/reservas/hoje", label: "Hoje", icon: Home },
  { to: "/reservas", label: "Calendário", icon: CalendarDays, exato: true },
  { to: "/reservas/tarefas", label: "Tarefas", icon: ClipboardList },
  { to: "/reservas/mensagens", label: "Mensagens", icon: MessageSquare },
  { to: "/reservas/agente", label: "Agente IA", icon: Bot },
  { to: "/reservas/hospedes", label: "Hóspedes", icon: Users },
  { to: "/reservas/avaliacoes", label: "Avaliações", icon: Star },
  { to: "/reservas/regras", label: "Regras", icon: Settings2 },
  { to: "/reservas/guia", label: "Guia", icon: BookOpen },
] as const;

export function ReservasNav() {
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "") || "/";
  return (
    <div className="sticky top-14 z-30 border-b border-border bg-background/90 backdrop-blur print:hidden">
      <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6">
        {ABAS.map((a) => {
          const ativo = "exato" in a ? path === a.to : path.startsWith(a.to);
          return (
            <Link
              key={a.to}
              to={a.to}
              className={
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition " +
                (ativo ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")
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

/** Cabecalho padrao das telas de operacao. */
export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">Reservas</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function Cartao({ titulo, acao, children, className = "" }: { titulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={"rounded-2xl border border-border bg-card " + className}>
      {(titulo || acao) && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h2 className="font-display text-lg font-semibold">{titulo}</h2>
          {acao}
        </div>
      )}
      {children}
    </section>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
