import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, MapPin, ScanFace, ShieldCheck } from "lucide-react";
import { Logo } from "@/modules/rh/components/Logo";
import { Button } from "@/modules/rh/components/ui/button";

export const Route = createFileRoute("/rh/")({
  head: () => ({
    meta: [
      { title: "Anjo Host ERP — Ponto por localização e reconhecimento facial" },
      { name: "description", content: "Sistema de RH Anjo Host: registro de ponto com GPS e rosto, equipe e aprovações." },
      { property: "og:title", content: "Anjo Host ERP" },
      { property: "og:description", content: "Ponto por localização e reconhecimento facial no padrão Anjo Host." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-brand text-sidebar-foreground">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-10">
        <header className="flex items-center justify-between">
          <Logo className="h-14" />
          <Button asChild variant="outline" className="border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
            <Link to="/rh/auth">Entrar</Link>
          </Button>
        </header>
        <main className="flex flex-1 flex-col justify-center py-16">
          <p className="text-sm font-medium uppercase tracking-[0.3em] text-primary">ERP Anjo Host</p>
          <h1 className="mt-4 max-w-2xl text-5xl font-semibold leading-tight md:text-6xl">
            O ponto da equipe, <span className="text-primary">na palma da mão.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-sidebar-foreground/70">
            Registro com localização e reconhecimento facial, aprovação pelo gestor e controle completo pelo RH.
          </p>
          <div className="mt-10">
            <Button asChild size="lg" className="shadow-brand">
              <Link to="/rh/auth">Acessar o sistema</Link>
            </Button>
          </div>
          <div className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: MapPin, t: "Localização", d: "Confere se está no local de trabalho" },
              { icon: ScanFace, t: "Rosto", d: "Compara com a foto cadastrada" },
              { icon: Clock, t: "Jornada", d: "Entrada, intervalo e saída" },
              { icon: ShieldCheck, t: "Aprovação", d: "Gestor e RH revisam exceções" },
            ].map((f) => (
              <div key={f.t} className="rounded-xl border border-sidebar-border p-5">
                <f.icon className="h-6 w-6 text-primary" />
                <h3 className="mt-3 font-semibold">{f.t}</h3>
                <p className="mt-1 text-sm text-sidebar-foreground/60">{f.d}</p>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
