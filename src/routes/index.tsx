import { createFileRoute } from "@tanstack/react-router";
import { MODULES } from "@/lib/modules";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Anjo Host — Gestão de temporada" }] }),
  component: Hub,
});

function Hub() {
  return (
    <div className="min-h-screen bg-[#F7F3EC]">
      <header className="bg-[#173230] text-[#F4EFE7]">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D3A85B]">Anjo Host</p>
          <h1 className="mt-3 font-display text-4xl font-semibold leading-tight md:text-5xl">
            Toda a operação de temporada em um só lugar
          </h1>
          <p className="mt-4 max-w-2xl text-[#F4EFE7]/80">
            Limpezas, captação, inventário, equipe, proprietários, comissões, operação e atendimento.
            Um login vale para todos os módulos.
          </p>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-4 px-6 py-10 sm:grid-cols-2 lg:grid-cols-4">
        {MODULES.map((m) => (
          <a
            key={m.id}
            href={`/${m.id}`}
            className="group rounded-2xl border border-[#D8CFC2] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#B8893B] hover:shadow-[0_12px_32px_-18px_rgb(30_61_58/0.45)]"
          >
            <h2 className="font-display text-lg font-semibold text-[#1E3D3A]">{m.title}</h2>
            <p className="mt-2 text-sm text-[#6A6259]">{m.description}</p>
            <span className="mt-4 inline-block text-sm font-medium text-[#B8893B] group-hover:underline">
              Abrir →
            </span>
          </a>
        ))}
      </main>
    </div>
  );
}
