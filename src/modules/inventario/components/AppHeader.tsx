import { Link, useNavigate } from "@tanstack/react-router";
import { KeyRound, LogOut } from "lucide-react";
import logo from "@/assets/anjohost-logo.svg";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { useMaster } from "@/modules/inventario/lib/use-master";

export function AppHeader({ children }: { children?: React.ReactNode }) {
  const navigate = useNavigate();
  const master = useMaster();
  return (
    <header className="sticky top-0 z-20 bg-ink text-ink-foreground">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link to="/inventario" className="shrink-0">
          <span className="font-display text-lg font-semibold tracking-tight text-[#D3A85B]">Inventário</span>
        </Link>
        <nav className="flex gap-1 text-sm">
          <Link to="/inventario" activeOptions={{ exact: true }} className="rounded-lg px-3 py-2 text-ink-muted hover:text-brand" activeProps={{ className: "text-brand font-semibold" }}>
            Acomodações
          </Link>
          <Link to="/inventario/distrato" className="rounded-lg px-3 py-2 text-ink-muted hover:text-brand" activeProps={{ className: "text-brand font-semibold" }}>
            Distrato
          </Link>
          <Link to="/inventario/vistoria" className="rounded-lg px-3 py-2 text-ink-muted hover:text-brand" activeProps={{ className: "text-brand font-semibold" }}>
            Vistoria
          </Link>
          {master && (
            <Link to="/inventario/usuarios" className="rounded-lg px-3 py-2 text-ink-muted hover:text-brand" activeProps={{ className: "text-brand font-semibold" }}>
              Usuários
            </Link>
          )}
        </nav>
        <div className="flex-1">{children}</div>
        <Link to="/inventario/senha" title="Minha conta (e-mail e senha)" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-muted transition-colors hover:text-brand" activeProps={{ className: "text-brand" }}>
          <KeyRound className="h-4 w-4" /> <span className="hidden sm:inline">Minha conta</span>
        </Link>
        <button
          onClick={async () => {
            await supabase.auth.signOut();
            navigate({ to: "/inventario/auth" });
          }}
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink-muted transition-colors hover:text-brand"
        >
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sair</span>
        </button>
      </div>
      <div className="h-1 bg-brand" />
    </header>
  );
}
