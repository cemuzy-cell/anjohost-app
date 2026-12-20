import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/comissoes/")({
  beforeLoad: () => {
    throw redirect({ to: "/comissoes/painel" });
  },
});
