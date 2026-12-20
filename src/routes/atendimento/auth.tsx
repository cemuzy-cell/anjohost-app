import { createFileRoute, redirect } from "@tanstack/react-router";

// Login unico do app: /login
export const Route = createFileRoute("/atendimento/auth")({
  beforeLoad: () => {
    throw redirect({ to: "/login", search: { next: "/atendimento" } });
  },
});
