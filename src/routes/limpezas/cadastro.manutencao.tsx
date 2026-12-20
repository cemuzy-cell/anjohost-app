import { createFileRoute } from "@tanstack/react-router";
import { ProfessionalSignup } from "@/modules/limpezas/components/ProfessionalSignup";

export const Route = createFileRoute("/limpezas/cadastro/manutencao")({
  head: () => ({
    meta: [
      { title: "Cadastro de manutenção e prestadores — Anjo Host" },
      { name: "description", content: "Lavanderias, chaveiros, manutenção e empresas especializadas: cadastre-se e receba chamados da Anjo Host." },
      { property: "og:title", content: "Cadastro de manutenção e prestadores — Anjo Host" },
      { property: "og:description", content: "Lavanderias, chaveiros, manutenção e empresas especializadas: cadastre-se e receba chamados da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ProfessionalSignup kind="maintenance" />,
});
