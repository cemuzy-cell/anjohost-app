import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/atendimento/")({
  beforeLoad: () => {
    throw redirect({ to: "/atendimento/inbox/$channel", params: { channel: "airbnb" } });
  },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Anjo Host Atendimento — Atendimento Anjo Host" },
      {
        name: "description",
        content: "Atenda hóspedes e proprietários da Anjo Host: Airbnb, Booking e WhatsApp juntos.",
      },
      { property: "og:title", content: "Anjo Host Atendimento — Atendimento Anjo Host" },
      {
        property: "og:description",
        content: "Atenda hóspedes e proprietários da Anjo Host: Airbnb, Booking e WhatsApp juntos.",
      },
    ],
  }),
});
