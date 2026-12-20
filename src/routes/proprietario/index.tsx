import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/proprietario/")({
  beforeLoad: () => {
    throw redirect({ to: "/proprietario/painel" });
  },
});
