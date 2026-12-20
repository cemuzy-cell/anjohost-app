import { createFileRoute } from "@tanstack/react-router";
import { ProfessionalSignup } from "@/modules/limpezas/components/ProfessionalSignup";

export const Route = createFileRoute("/limpezas/cadastro/limpeza")({
  head: () => ({
    meta: [
      { title: "Cadastro de diaristas de limpeza — Anjo Host" },
      { name: "description", content: "Cadastre-se como diarista de limpeza da Anjo Host e crie seu acesso." },
      { property: "og:title", content: "Cadastro de diaristas de limpeza — Anjo Host" },
      { property: "og:description", content: "Cadastre-se como diarista de limpeza da Anjo Host e crie seu acesso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <ProfessionalSignup kind="cleaner" />,
});
