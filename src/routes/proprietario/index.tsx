import { createFileRoute, Link } from "@tanstack/react-router";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import { Button } from "@/modules/proprietario/components/ui/button";

export const Route = createFileRoute("/proprietario/")({
  head: () => ({
    meta: [
      { title: "Anjo Host Investidor — Painel do proprietário" },
      { name: "description", content: "Acompanhe reservas, custos, rentabilidade e valorização do seu imóvel Anjo Host." },
      { property: "og:title", content: "Anjo Host Investidor" },
      { property: "og:description", content: "Reservas, custos, rentabilidade e valorização do seu imóvel em um só lugar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ink px-6 text-ink-foreground">
      <img src={logo.url} alt="Anjo Host" className="object-contain w-64" />
      <p className="mt-8 max-w-md text-center text-ink-foreground/70">
        Painel do investidor: reservas, custos, rentabilidade e valorização do seu imóvel.
      </p>
      <Link to="/proprietario/auth" className="mt-8 rounded-full bg-primary px-8 py-3 font-semibold text-primary-foreground transition hover:opacity-90">
        Entrar no painel
      </Link>
      <Button asChild variant="outline" className="mt-4"><Link to="/proprietario/demo">Explorar demonstração</Link></Button>
    </main>
  );
}
