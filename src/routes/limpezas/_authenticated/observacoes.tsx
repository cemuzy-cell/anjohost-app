import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { ObservationsThread } from "@/modules/limpezas/components/ObservationsThread";
import { useApartments } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/observacoes")({
  head: () => ({
    meta: [
      { title: "Observações — Anjo Host" },
      { name: "description", content: "Recados e observações entre clientes, equipe e supervisão." },
      { property: "og:title", content: "Observações — Anjo Host" },
      { property: "og:description", content: "Recados e observações entre clientes, equipe e supervisão." },
    ],
  }),
  component: Observations,
});

function Observations() {
  const { data: apts = [] } = useApartments();
  const [apt, setApt] = useState("");
  return (
    <>
      <PageHeader eyebrow="Recados" title="Observações">
        <select className="h-9 rounded-full border border-input bg-card px-3 text-sm" value={apt} onChange={(e) => setApt(e.target.value)}>
          <option value="">Todos / geral</option>
          {apts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </PageHeader>
      <section className="panel mx-auto max-w-3xl p-5">
        <ObservationsThread key={apt} apartmentId={apt || null} showContext />
      </section>
    </>
  );
}
