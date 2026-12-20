import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Sparkles, Wrench } from "lucide-react";
import { KIND_TITLE, Shell } from "@/modules/limpezas/components/ProfessionalSignup";

export const Route = createFileRoute("/limpezas/cadastro/")({
  head: () => ({
    meta: [
      { title: "Seja um profissional parceiro — Anjo Host" },
      { name: "description", content: "Cadastre-se como prestador de serviço (lavanderia, chaveiro, manutenção) ou diarista de limpeza da Anjo Host." },
      { property: "og:title", content: "Seja um profissional parceiro — Anjo Host" },
      { property: "og:description", content: "Cadastre-se como prestador de serviço (lavanderia, chaveiro, manutenção) ou diarista de limpeza da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Choose,
});

function Choose() {
  const opts = [
    { to: "/limpezas/cadastro/manutencao" as const, icon: Wrench, t: KIND_TITLE.maintenance, d: "Lavanderias, aluguel de enxoval, chaveiros, eletricistas, encanadores, técnicos de ar-condicionado, pintores e empresas especializadas." },
    { to: "/limpezas/cadastro/limpeza" as const, icon: Sparkles, t: KIND_TITLE.cleaner, d: "Faxineiras e diaristas para limpezas de check-out e faxinas." },
  ];
  return (
    <Shell>
      <div className="eyebrow">Cadastro de profissionais</div>
      <h1 className="text-3xl font-bold text-wine">Trabalhe com a Anjo Host</h1>
      <p className="mt-1 text-sm text-muted-foreground">Escolha o tipo de cadastro.</p>
      <div className="mt-6 grid gap-3">
        {opts.map((o) => (
          <Link key={o.to} to={o.to} className="flex items-center gap-4 rounded-2xl border bg-card p-5 transition-colors hover:border-primary hover:bg-accent">
            <div className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              <o.icon className="size-6" />
            </div>
            <div className="flex-1">
              <div className="font-display text-lg font-bold">{o.t}</div>
              <div className="text-sm text-muted-foreground">{o.d}</div>
            </div>
            <ChevronRight className="size-5 text-muted-foreground" />
          </Link>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Já tem cadastro? <Link to="/limpezas/auth" className="font-semibold text-wine underline">Entrar</Link>
      </p>
    </Shell>
  );
}
