import { createFileRoute } from "@tanstack/react-router";
import { DemoPanel } from "@/modules/proprietario/components/DemoPanel";

export const Route = createFileRoute("/proprietario/demo")({
  validateSearch: (s: Record<string, unknown>): { nome?: string } => typeof s["nome"] === "string" ? { nome: s["nome"].slice(0, 80) } : {},
  head: () => ({ meta: [
    { title: "Demonstração — Anjo Host Investidor" },
    { name: "description", content: "Conheça o painel Anjo Host com apartamentos, reservas, custos e rendimentos inteiramente simulados." },
    { property: "og:title", content: "Demonstração — Anjo Host Investidor" },
    { property: "og:description", content: "Explore resultados mensais, reservas detalhadas e a visão anual com uma conta fictícia." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: DemoPage,
});

function DemoPage() {
  const { nome } = Route.useSearch();
  return <DemoPanel guestName={nome || "Marina"} />;
}