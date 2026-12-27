import { locale } from "@/lib/i18n";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ModuleBar } from "@/components/ModuleBar";
import { modulosVisiveis, type ModuleInfo } from "@/lib/modules";
import { useSessionUser } from "@/lib/session";
import { useAcesso } from "@/lib/access";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({ meta: [{ title: "Início · Anjo Host" }] }),
  component: Hub,
});

const GROUPS: ModuleInfo["group"][] = ["Operação", "Comercial", "Gestão", "Financeiro"];

function greeting() {
  const h = Number(new Intl.DateTimeFormat(locale(), { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

function Hub() {
  const { user } = useSessionUser();
  const acesso = useAcesso();
  const liberados = acesso ? modulosVisiveis(acesso) : [];
  const first = user?.name.split(" ")[0] ?? "";
  const today = new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date());

  return (
    <div className="min-h-screen bg-background">
      <ModuleBar current="" />

      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-12 sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#B8893B]">{today.charAt(0).toUpperCase() + today.slice(1)}</p>
          <h1 className="mt-3 font-display text-4xl font-medium tracking-tight text-foreground sm:text-[52px] sm:leading-[1.05]">
            {greeting()}{first ? `, ${first}` : ""}.
          </h1>
          <p className="mt-3 max-w-xl text-[15px] text-muted-foreground">
            {acesso?.cliente_nome ? <><span className="font-medium text-foreground">{acesso.cliente_nome}</span> · </> : null}
            Escolha por onde começar. Você troca de módulo a qualquer momento pela barra de cima.
          </p>
          {(acesso?.master || acesso?.papel === "admin") && (
            <div className="mt-6 flex flex-wrap gap-2">
              {acesso.master && (
                <a href="/clientes" className="inline-flex h-9 items-center rounded-lg bg-[#1E3D3A] px-4 text-sm font-medium text-[#F4EFE7] hover:bg-[#173230]">Painel de clientes</a>
              )}
              {acesso.master && (
                <a href="/clientes?aba=leads" className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-secondary">Contatos do site</a>
              )}
              {acesso.papel === "admin" && (
                <a href="/acessos" className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-secondary">Acessos da equipe</a>
              )}
            </div>
          )}
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-10 px-5 py-10 sm:px-8">
        {acesso && !acesso.cliente_id && !acesso.master && (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
            <p className="font-display text-lg font-semibold text-[#1A201E]">Seu acesso ainda não foi liberado</p>
            <p className="mt-1">Peça ao administrador da sua empresa para incluir você na equipe do app.</p>
          </div>
        )}
        {GROUPS.filter((g) => liberados.some((m) => m.group === g)).map((g) => (
          <section key={g}>
            <h2 className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{g}</h2>
            <div className="grid overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 1 }}>
              {liberados.filter((m) => m.group === g).map((m) => (
                <a
                  key={m.id}
                  href={m.home}
                  className="group relative flex items-start gap-4 bg-card p-5 transition hover:bg-[#FCFBF8]"
                >
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border text-[#1E3D3A] transition group-hover:border-[#B8893B]/60 group-hover:text-[#B8893B]">
                    <m.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[18px] font-medium text-foreground">{m.title}</span>
                    <span className="mt-1 block text-sm leading-snug text-muted-foreground">{m.description}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#B8893B] opacity-0 transition group-hover:opacity-100" />
                </a>
              ))}
              {/* completa a ultima linha da grade para nao aparecer o fundo das divisorias */}
              {(() => {
                const n = liberados.filter((m) => m.group === g).length;
                const lg = (3 - (n % 3)) % 3;
                const sm = n % 2;
                return (
                  <>
                    {Array.from({ length: lg }, (_, i) => <div key={`lg${i}`} aria-hidden className="hidden bg-card lg:block" />)}
                    {sm > 0 && <div aria-hidden className="hidden bg-card sm:block lg:hidden" />}
                  </>
                );
              })()}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
