import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { KeyRound, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import logo from "@/assets/anjohost-logo.svg";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { ROLE_LABEL, useMe, type Role } from "@/modules/limpezas/lib/app";
import { setPreview, useSettings } from "@/modules/limpezas/lib/settings";

type NavItem = { to: string; label: string; masterOnly?: boolean };
type NavGroup = { title: string; items: NavItem[] };

const NAV: Record<Exclude<Role, "master">, NavGroup[]> = {
  operator: [
    { title: "Operação dos clientes", items: [
      { to: "/limpezas/painel", label: "Calendário e distribuição" },
      { to: "/limpezas/reservas", label: "Reservas" },
      { to: "/limpezas/apartamentos", label: "Apartamentos" },
      { to: "/limpezas/equipe", label: "Equipe dos clientes" },
    ] },
    { title: "Conta", items: [{ to: "/limpezas/conta", label: "Minha conta" }] },
  ],
  supervisor: [
    {
      title: "Operação",
      items: [
        { to: "/limpezas/painel", label: "Calendário" },
        { to: "/limpezas/reservas", label: "Reservas" },
        { to: "/limpezas/realizadas", label: "Realizadas" },
        { to: "/limpezas/chamados", label: "Chamados" },
        { to: "/limpezas/observacoes", label: "Observações" },
      ],
    },
    {
      title: "Cadastros",
      items: [
        { to: "/limpezas/apartamentos", label: "Apartamentos" },
        { to: "/limpezas/equipe", label: "Equipe" },
        { to: "/limpezas/enxoval", label: "Enxoval" },
      ],
    },
    {
      title: "Treinamento",
      items: [
        { to: "/limpezas/treinamento", label: "Visão limpeza" },
        { to: "/limpezas/cursos", label: "Cursos" },
      ],
    },
    {
      title: "Financeiro",
      items: [
        { to: "/limpezas/precos", label: "Preços", masterOnly: true },
        { to: "/limpezas/relatorios", label: "Fechamento", masterOnly: true },
        { to: "/limpezas/custos", label: "Custos", masterOnly: true },
      ],
    },
    {
      title: "Sistema",
      items: [
        { to: "/limpezas/integracoes", label: "Integrações" },
        { to: "/limpezas/historico", label: "Histórico", masterOnly: true },
        { to: "/limpezas/conta", label: "Minha conta" },
      ],
    },
  ],
  cleaner: [
    {
      title: "Meu trabalho",
      items: [
        { to: "/limpezas/painel", label: "Minhas limpezas" },
        { to: "/limpezas/cursos", label: "Cursos e contrato" },
        { to: "/limpezas/observacoes", label: "Observações" },
      ],
    },
    { title: "Conta", items: [{ to: "/limpezas/conta", label: "Minha conta" }] },
  ],
  client: [
    {
      title: "Operação",
      items: [
        { to: "/limpezas/painel", label: "Calendário" },
        { to: "/limpezas/reservas", label: "Reservas" },
        { to: "/limpezas/chamados", label: "Chamados" },
        { to: "/limpezas/observacoes", label: "Observações" },
      ],
    },
    {
      title: "Minha empresa",
      items: [
        { to: "/limpezas/apartamentos", label: "Apartamentos" },
        { to: "/limpezas/equipe", label: "Equipe" },
        { to: "/limpezas/enxoval", label: "Enxoval" },
        { to: "/limpezas/relatorios", label: "Relatórios" },
      ],
    },
    {
      title: "Sistema",
      items: [
        { to: "/limpezas/integracoes", label: "Integrações" },
        { to: "/limpezas/conta", label: "Minha conta" },
      ],
    },
  ],
  maintenance: [
    {
      title: "Meu trabalho",
      items: [
        { to: "/limpezas/chamados", label: "Meus chamados" },
        { to: "/limpezas/conta", label: "Minha conta" },
      ],
    },
  ],
};

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/limpezas/auth", replace: true });
  }

  const role = (me?.role ?? null) as Exclude<Role, "master"> | null;
  const { data: settings } = useSettings();
  const master = !!me?.isMaster && !me?.preview;
  const groups = (role ? NAV[role] : [])
    .map((g) => ({
      ...g,
      items: [...g.items, ...(me?.isCleaningSupervisor && g.title === "Operação dos clientes" ? [{ to: "/limpezas/cursos", label: "Cursos e contrato" }] : [])].filter(
        (i) => (!i.masterOnly || master) && !(role === "cleaner" && i.to === "/limpezas/observacoes" && settings && !settings.perms.allow_observations),
      ),
    }))
    .filter((g) => g.items.length > 0);
  const initials = (me?.profile?.full_name ?? "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const nav = (
    <nav className="flex flex-col gap-5 px-3 py-4">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{g.title}</div>
          <div className="flex flex-col gap-0.5">
            {g.items.map((i) => (
              <Link
                key={i.to}
                to={i.to}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                activeProps={{ className: "!bg-sidebar-primary !text-sidebar-primary-foreground" }}
              >
                {i.label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <Link to="/limpezas/painel" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
      <img src={logo} alt="Anjo Host" className="object-contain h-10 w-auto" />
      <div className="leading-none">
        <div className="font-display text-lg font-bold text-wine">Anjo Host</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Gestão de limpezas</div>
      </div>
    </Link>
  );

  return (
    <div className="min-h-screen bg-background md:flex">
      {/* Coluna lateral (computador/tablet) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border px-5">{brand}</div>
        <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
      </aside>

      {/* Coluna lateral (celular) */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button className="absolute inset-0 bg-foreground/40" aria-label="Fechar menu" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-5">
              {brand}
              <button onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent" aria-label="Fechar menu">
                <X className="size-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 md:px-6">
            <button
              onClick={() => setOpen(true)}
              className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent md:hidden"
              aria-label="Menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="md:hidden">{brand}</div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {role && (
                <span className="hidden rounded-full border bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground sm:inline">
                  {master ? "Master" : me?.isCleaningSupervisor ? "Supervisão de Limpeza" : ROLE_LABEL[role]}
                </span>
              )}
              <div className="grid size-9 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                {initials}
              </div>
              <Link
                to="/limpezas/conta"
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                aria-label="Trocar minha senha"
                title="Trocar minha senha"
              >
                <KeyRound className="size-4" />
              </Link>
              <button
                onClick={signOut}
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                aria-label="Sair"
              >
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
        </header>
        {me?.preview && (
          <div className="bg-wine-gradient px-4 py-2 text-center text-sm font-semibold text-primary-foreground">
            Você está vendo como {me.profile?.full_name} (faxineira) — nada é salvo.{" "}
            <button className="ml-2 rounded-full bg-card px-3 py-0.5 text-xs font-bold text-wine" onClick={() => { setPreview(null); navigate({ to: "/limpezas/treinamento" }); }}>
              Voltar à supervisão
            </button>
          </div>
        )}
        <main className="mx-auto max-w-[1400px] px-4 py-6 md:px-6 md:py-8">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : !role ? (
            <PendingAccess />
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

function PendingAccess() {
  const { data: app } = useQuery({
    queryKey: ["my-application"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data } = await supabase.from("professional_applications").select("status, kind").eq("user_id", u.user.id).maybeSingle();
      return data;
    },
  });
  const refused = app?.status === "recusado";
  return (
    <div className="panel mx-auto max-w-md p-8 text-center">
      <h1 className="text-2xl font-bold text-wine">{refused ? "Cadastro não aprovado" : app ? "Cadastro em análise" : "Aguardando liberação"}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {refused
          ? "A Anjo Host não aprovou seu cadastro neste momento. Em caso de dúvida, fale com a supervisão."
          : app
            ? `Recebemos seu cadastro de ${app.kind === "maintenance" ? "prestador de serviço" : "diarista de limpeza"}. A supervisão da Anjo Host vai analisar e liberar seu acesso. Volte aqui depois para conferir.`
            : "Sua conta foi criada. A supervisão da Anjo Host precisa definir seu perfil para liberar o acesso."}
      </p>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h1 className="text-3xl font-bold leading-tight text-foreground md:text-4xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    solicitada: "bg-primary text-primary-foreground",
    agendada: "bg-secondary text-secondary-foreground",
    em_andamento: "bg-warning-soft text-warning",
    concluida: "bg-success-soft text-success",
    cancelada: "bg-muted text-muted-foreground line-through",
  };
  const label: Record<string, string> = {
    solicitada: "Solicitada",
    agendada: "Agendada",
    em_andamento: "Em andamento",
    concluida: "Concluída",
    cancelada: "Cancelada",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${map[status] ?? ""}`}>
      {label[status] ?? status}
    </span>
  );
}
