import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/modules/comissoes/components/ui/button";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export const Route = createFileRoute("/comissoes/")({
  head: () => ({
    meta: [
      { title: "Anjo Host Commission — Comissões da equipe" },
      { name: "description", content: "Lance, valide e acompanhe as comissões da equipe Anjo Host." },
      { property: "og:title", content: "Anjo Host Commission" },
      { property: "og:description", content: "Lance, valide e acompanhe as comissões da equipe Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 px-6 text-center" style={{ backgroundImage: "var(--gradient-glow)" }}>
      <img src={logo.url} alt="Anjo Host" className="object-contain h-40 w-40 rounded-2xl" />
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">
          Anjo Host <span className="text-primary">Commission</span>
        </h1>
        <p className="mt-3 max-w-md text-muted-foreground">
          Lance suas vendas, acompanhe a validação e veja quanto você já ganhou em comissões.
        </p>
      </div>
      <Button asChild size="lg">
        <Link to="/comissoes/painel">Entrar no painel</Link>
      </Button>
    </main>
  );
}
