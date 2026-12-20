import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { useAccess } from "@/modules/proprietario/hooks/use-session";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import { ChangePasswordDialog } from "@/modules/proprietario/components/ChangePasswordDialog";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: access } = useAccess();
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function out() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/proprietario/auth", replace: true });
  }
  const link = "rounded-full px-4 py-1.5 text-sm text-ink-foreground/70 hover:text-ink-foreground";
  const active = { className: "bg-primary !text-primary-foreground font-semibold" };
  return (
    <div className="min-h-screen">
      <header className="bg-ink text-ink-foreground">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
          <span className="font-display text-lg font-semibold tracking-tight text-[#D3A85B]">Proprietário</span>
          <nav className="flex gap-1">
            <Link to="/proprietario/painel" className={link} activeProps={active}>Meu imóvel</Link>
            {access?.isStaff && <Link to="/proprietario/master" className={link} activeProps={active}>{access?.isAdmin ? "Master" : "Equipe"}</Link>}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <ChangePasswordDialog triggerClassName="text-sm text-ink-foreground/70 hover:text-ink-foreground" />
            <button onClick={out} className="text-sm text-ink-foreground/70 hover:text-ink-foreground">Sair</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
    </div>
  );
}
