import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, Gauge, GraduationCap, LogOut, Users } from "lucide-react";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { CHANNELS, type Channel } from "@/modules/atendimento/lib/channels";
import { channelCountsQuery, initials, meQuery } from "@/modules/atendimento/lib/inbox-data";
import { levelLabel } from "@/modules/atendimento/lib/access-levels";
import { useInboxLive } from "@/modules/atendimento/hooks/use-inbox-live";
import { ChannelDot } from "./channel-dot";
import { Button } from "@/modules/atendimento/components/ui/button";
import { cn } from "@/modules/atendimento/lib/utils";

const GROUPS: Array<{ title: string; channels: Channel[] }> = [
  { title: "Guesty", channels: ["airbnb", "booking", "guesty_outros"] },
  { title: "WhatsApp", channels: ["whatsapp_hospede", "whatsapp_proprietario"] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me, isLoading, isError, refetch } = useQuery(meQuery);
  const approved = Boolean(me?.profile?.approved);
  useInboxLive(approved && me?.level !== "demo", Boolean(me && me.level !== "demo"));
  const { data: counts } = useQuery({ ...channelCountsQuery, enabled: approved });
  const navigate = useNavigate();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/atendimento/auth" });
  };

  if (isLoading) {
    return <div className="flex h-screen items-center justify-center text-muted-foreground">Carregando…</div>;
  }

  if (isError || !me) {
    return <div className="flex h-screen flex-col items-center justify-center gap-3 text-muted-foreground"><p>Não foi possível verificar seu acesso.</p><Button variant="outline" onClick={() => void refetch()}>Tentar novamente</Button><Button variant="ghost" onClick={signOut}>Sair</Button></div>;
  }

  if (me && !approved) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sidebar px-6">
        <div className="max-w-md text-center">
          <img src={logo.url} alt="Anjo Host" className="object-contain mx-auto h-16 w-auto" />
          <div className="mx-auto mt-8 flex size-12 items-center justify-center rounded-full bg-accent text-primary">
            <Clock className="size-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold">Aguardando aprovação</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sua conta foi criada. A Supervisão da Anjo Host precisa liberar seu acesso ao
            atendimento.
          </p>
          <Button variant="outline" className="mt-6" onClick={signOut}>
            Sair
          </Button>
        </div>
      </div>
    );
  }

  const name = me?.profile?.full_name || me?.email || "";

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="px-5 pt-5 pb-4">
          <img src={logo.url} alt="Anjo Host" className="object-contain h-10 w-auto" />
          <p className="mt-3 font-display text-sm font-semibold tracking-wide text-primary">
            Anjo Host Atendimento
          </p>
        </div>
        <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-2">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {g.title}
              </p>
              <ul className="space-y-0.5">
                {g.channels.map((id) => {
                  const ch = CHANNELS.find((c) => c.id === id);
                  if (!ch) return null;
                  const c = counts?.[id];
                  if (id === "guesty_outros" && !c?.open) return null;
                  return (
                    <li key={id}>
                      <Link
                        to="/atendimento/inbox/$channel"
                        params={{ channel: id }}
                        className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        activeProps={{
                          className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
                        }}
                      >
                        <ChannelDot channel={id} />
                        <span className="flex-1 truncate">{ch.label}</span>
                        {c?.unread ? (
                          <span className="rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold leading-none text-primary-foreground">
                            {c.unread}
                          </span>
                        ) : c?.free ? (
                          <span className="text-[11px] text-muted-foreground">{c.free} livres</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Gestão
            </p>
            {me?.isAdmin && (
              <Link
                to="/atendimento/supervisao"
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium" }}
              >
                <Gauge className="size-4" />
                <span>Supervisão</span>
              </Link>
            )}
            {me?.isAdmin && (
              <Link
                to="/atendimento/treinar-ia"
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium" }}
              >
                <GraduationCap className="size-4" />
                <span>Treinar IA</span>
              </Link>
            )}
            <Link
              to="/atendimento/equipe"
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium" }}
            >
              <Users className="size-4" />
              <span>Equipe</span>
            </Link>
          </div>
        </nav>
        <div className="flex items-center gap-3 border-t border-sidebar-border px-4 py-3">
          <div className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initials(name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="text-[11px] text-muted-foreground">
              {levelLabel(me?.level)}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair">
            <LogOut />
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile channel bar */}
        <div className="scrollbar-thin flex items-center gap-1 overflow-x-auto border-b bg-sidebar px-2 py-2 md:hidden">
          <img src={logo.url} alt="Anjo Host" className="object-contain mr-2 h-7 w-auto" />
          {CHANNELS.filter((c) => c.id !== "guesty_outros").map((c) => (
            <Link
              key={c.id}
              to="/atendimento/inbox/$channel"
              params={{ channel: c.id }}
              className={cn("flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground")}
              activeProps={{ className: "bg-sidebar-accent text-foreground" }}
            >
              <ChannelDot channel={c.id} />
              {c.short}
            </Link>
          ))}
        </div>
        {me?.level === "demo" && <div className="border-b bg-secondary px-4 py-2 text-sm text-muted-foreground">Demo · Conversas fictícias · Somente visualização</div>}
        <main className="flex min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
