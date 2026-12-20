import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Camera, ClipboardCheck, FileBarChart } from "lucide-react";
import logoWhite from "@/assets/anjohost-logo.svg";

export const Route = createFileRoute("/limpezas/")({
  head: () => ({
    meta: [
      { title: "Anjo Host — App de gestão de limpezas" },
      {
        name: "description",
        content:
          "Calendário de limpezas, checklist, fotos antes e depois, enxoval e relatórios para anfitriões e empresas de temporada.",
      },
      { property: "og:title", content: "Anjo Host — App de gestão de limpezas" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        property: "og:description",
        content: "Acompanhe cada limpeza do seu imóvel com fotos, checklist e relatórios.",
      },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: CalendarDays, t: "Calendário de limpezas", d: "Veja e distribua as limpezas da semana." },
  { icon: ClipboardCheck, t: "Checklist por imóvel", d: "Cada etapa marcada pela equipe." },
  { icon: Camera, t: "Fotos e vídeos", d: "Registro de antes e depois em cada limpeza." },
  { icon: FileBarChart, t: "Fechamento", d: "Relatórios por período, cliente e faxineira." },
];

function Index() {
  return (
    <div className="min-h-screen bg-wine-gradient text-primary-foreground">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <img src={logoWhite} alt="Anjo Host" className="object-contain h-12 w-auto" />
          <Link
            to="/limpezas/auth"
            className="rounded-full border border-primary-foreground/40 px-5 py-2 text-sm font-semibold hover:bg-primary-foreground/10"
          >
            Entrar
          </Link>
        </header>
        <section className="flex flex-1 flex-col justify-center py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
            Área do cliente e da equipe
          </p>
          <h1 className="mt-3 max-w-3xl text-5xl font-extrabold leading-[1.02] md:text-7xl">
            Cada limpeza, registrada do começo ao fim.
          </h1>
          <p className="mt-5 max-w-xl text-lg opacity-85">
            Anfitriões e empresas de temporada acompanham o calendário, o checklist e as fotos de
            antes e depois dos seus apartamentos.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/limpezas/auth"
              className="inline-flex rounded-full bg-primary-foreground px-7 py-3 font-display text-lg font-bold text-wine hover:opacity-90"
            >
              Acessar o app
            </Link>
            <Link
              to="/limpezas/cadastro"
              className="inline-flex rounded-full border border-primary-foreground/50 px-7 py-3 font-display text-lg font-bold hover:bg-primary-foreground/10"
            >
              Sou profissional — quero me cadastrar
            </Link>
          </div>
        </section>
        <section className="grid gap-4 pb-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.t} className="rounded-2xl border border-primary-foreground/20 bg-primary-foreground/5 p-5">
              <f.icon className="size-6" />
              <h3 className="mt-3 text-lg font-bold">{f.t}</h3>
              <p className="text-sm opacity-80">{f.d}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
