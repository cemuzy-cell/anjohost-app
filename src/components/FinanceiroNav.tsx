import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, Calculator, Wallet } from "lucide-react";
import { useAcesso } from "@/lib/access";

const ABAS = [
  { to: "/financeiro", label: "Resultado do mês", icon: Wallet, exato: true },
  { to: "/financeiro/analitica", label: "Analítica", icon: BarChart3 },
  { to: "/financeiro/impostos", label: "Simulador de impostos", icon: Calculator },
] as const;

export function FinanceiroNav() {
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "") || "/";
  const hotel = useAcesso()?.tipo === "hotel";
  return (
    <div className="sticky top-14 z-30 border-b border-border bg-background/90 backdrop-blur print:hidden">
      <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
        {ABAS.filter((a) => !(hotel && a.to === "/financeiro/analitica")).map((a) => {
          const ativo = "exato" in a ? path === a.to : path.startsWith(a.to);
          return (
            <Link key={a.to} to={a.to} className={"flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition " + (ativo ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
              <a.icon className="h-4 w-4" /> {a.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
