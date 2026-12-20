import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Moon, Sun, CalendarCheck, ClipboardList, Repeat2 } from "lucide-react";
import { Button } from "@/modules/operacao/components/ui/button";
import { SuhLogo } from "@/modules/operacao/components/brand";

export const Route = createFileRoute("/operacao/")({
  head: () => ({
    meta: [
      { title: "Operação Dia e Noite · Anjo Host" },
      {
        name: "description",
        content:
          "Acompanhe check-ins, registre demandas e faça o repasse de turno da operação Anjo Host.",
      },
      { property: "og:title", content: "Operação Dia e Noite · Anjo Host" },
      {
        property: "og:description",
        content:
          "Acompanhe check-ins, registre demandas e faça o repasse de turno da operação Anjo Host.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: CalendarCheck, title: "Check-ins", text: "Chegadas do dia em tempo real." },
  { icon: ClipboardList, title: "Demandas", text: "Atendimento, manutenção, proprietário e mais." },
  { icon: Repeat2, title: "Repasse de turno", text: "Nada se perde na troca Day ↔ Night." },
];

function Index() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-background bg-gradient-hero">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center justify-between">
          <SuhLogo className="h-10" />
          <Button asChild variant="ghost">
            <Link to="/operacao/auth">Entrar</Link>
          </Button>
        </header>

        <section className="flex flex-1 flex-col justify-center py-16">
          <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground animate-rise">
            <Sun className="size-4 text-day" />
            <span>Day</span>
            <span className="text-border">/</span>
            <Moon className="size-4 text-night" />
            <span>Night</span>
          </div>
          <h1 className="mt-6 max-w-3xl text-5xl font-bold leading-[1.05] md:text-7xl animate-rise">
            Operação <span className="text-primary">Day &amp; Night</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground animate-rise">
            A central da operação Anjo Host. Cada demanda registrada, acompanhada e finalizada — em
            qualquer turno.
          </p>
          <div className="mt-10 animate-rise">
            <Button asChild variant="brand" size="lg" className="h-12 px-7 text-base">
              <Link to="/operacao/auth">
                Acessar a central <ArrowRight />
              </Link>
            </Button>
          </div>

          <div className="mt-20 grid gap-4 md:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border bg-card/60 p-6 shadow-card">
                <f.icon className="size-6 text-primary" />
                <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
