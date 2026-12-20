import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Clock, History, ScanFace, Users, MapPin, UserCog, LogOut, Receipt, Palmtree, Gift, Handshake, FileSignature, ClipboardList, KeyRound } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Logo } from "./Logo";
import { useMe } from "@/modules/rh/hooks/use-me";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/rh/auth", replace: true });
  }

  const item = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
  const active = { className: "bg-sidebar-accent text-sidebar-primary" };

  const links = [
    { to: "/rh/painel", label: "Bater ponto", icon: Clock, show: true },
    { to: "/rh/historico", label: "Meu histórico", icon: History, show: true },
    { to: "/rh/cadastro-facial", label: "Cadastro facial", icon: ScanFace, show: true },
    { to: "/rh/fechamento", label: "Fechamento do mês", icon: FileSignature, show: true },
    { to: "/rh/equipe", label: "Aprovar pontos", icon: Users, show: !!(me?.isRH || me?.isGestor) },
    { to: "/rh/locais", label: "Locais de trabalho", icon: MapPin, show: !!me?.isRH },
    { to: "/rh/funcionarios", label: "Funcionários", icon: UserCog, show: !!(me?.isRH || me?.isMaster) },
    { to: "/rh/cadastros", label: "Cadastrar / remover funcionários", icon: ClipboardList, show: !!(me?.isRH || me?.isMaster || me?.isGestor) },
    { to: "/rh/contracheque", label: "Contracheque", icon: Receipt, show: true },
    { to: "/rh/beneficios", label: "Benefícios", icon: Gift, show: true },
    { to: "/rh/convenios", label: "Convênios", icon: Handshake, show: true },
    { to: "/rh/minha-senha", label: "Minha conta (e-mail e senha)", icon: KeyRound, show: true },
  ] as const;

  const soon = [
    { label: "Férias", icon: Palmtree },
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="print:hidden bg-sidebar md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 flex flex-col">
        <div className="flex items-center justify-between p-5">
          <span className="font-display text-lg font-semibold tracking-tight text-primary">Equipe e RH</span>
          <button onClick={signOut} className="md:hidden text-sidebar-foreground/70" aria-label="Sair">
            <LogOut className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:overflow-visible">
          {links.filter((l) => l.show).map((l) => (
            <Link key={l.to} to={l.to} className={item} activeProps={active}>
              <l.icon className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">{l.label}</span>
            </Link>
          ))}
          <p className="hidden md:block mt-5 px-3 text-[10px] uppercase tracking-widest text-sidebar-foreground/40">Em breve</p>
          {soon.map((s) => (
            <span key={s.label} className="hidden md:flex items-center gap-3 px-3 py-2 text-sm text-sidebar-foreground/35">
              <s.icon className="h-4 w-4" /> {s.label}
            </span>
          ))}
        </nav>
        <div className="hidden md:block border-t border-sidebar-border p-4">
          <p className="truncate text-sm text-sidebar-foreground">{me?.profile?.full_name || me?.email}</p>
          <p className="text-xs text-sidebar-primary uppercase">{me ? [me.isMaster && "Master", me.isRH && "Supervisor", me.isGestor && "Gestor"].filter(Boolean).join(" · ") || "Funcionário" : ""}</p>
          <button onClick={signOut} className="mt-3 flex items-center gap-2 text-xs text-sidebar-foreground/60 hover:text-sidebar-foreground">
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>
        </div>
      </aside>
      <main className="flex-1 p-5 md:p-10 print:p-0">{children}</main>
    </div>
  );
}
