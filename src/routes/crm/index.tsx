import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/crm/")({
  beforeLoad: () => {
    throw redirect({ to: "/crm/leads" });
  },
  head: () => ({
    meta: [
      { title: "Anjo Host CRM — Leads de captação" },
      { name: "description", content: "CRM Anjo Host para leads de captação de temporada, venda e anúncios." },
      { property: "og:title", content: "Anjo Host CRM — Leads de captação" },
      { property: "og:description", content: "CRM Anjo Host para leads de captação de temporada, venda e anúncios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
