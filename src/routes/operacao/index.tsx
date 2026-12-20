import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/operacao/")({
  beforeLoad: () => {
    throw redirect({ to: "/operacao/painel" });
  },
});
