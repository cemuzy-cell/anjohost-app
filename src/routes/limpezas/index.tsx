import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/limpezas/")({
  beforeLoad: () => {
    throw redirect({ to: "/limpezas/painel" });
  },
});
