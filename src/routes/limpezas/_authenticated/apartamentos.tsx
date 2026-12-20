import { createFileRoute, Link } from "@tanstack/react-router";
import { Bath, BedDouble } from "lucide-react";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { SIZE_LABEL, useApartments, useMe } from "@/modules/limpezas/lib/app";
import { ApartmentDialog, Cover } from "@/modules/limpezas/components/ApartmentBits";

export const Route = createFileRoute("/limpezas/_authenticated/apartamentos")({
  head: () => ({
    meta: [
      { title: "Apartamentos — Anjo Host" },
      { name: "description", content: "Informações e fotos dos apartamentos atendidos." },
      { property: "og:title", content: "Apartamentos — Anjo Host" },
      { property: "og:description", content: "Informações e fotos dos apartamentos atendidos." },
    ],
  }),
  component: Apartments,
});

function Apartments() {
  const { data: me } = useMe();
  const { data = [] } = useApartments();
  return (
    <>
      <PageHeader eyebrow={`${data.length} imóveis`} title="Apartamentos">
        {me?.role === "supervisor" && <ApartmentDialog />}
      </PageHeader>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((a) => (
          <Link key={a.id} to="/limpezas/apartamentos/$id" params={{ id: a.id }} className="panel overflow-hidden transition-shadow hover:shadow-soft">
            <Cover path={a.photo_path} />
            <div className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">{a.companies?.name ?? "Sem cliente"}</div>
              <h3 className="text-xl font-bold">{a.name}</h3>
              <p className="text-sm text-muted-foreground">{a.neighborhood || a.address || "—"}</p>
              <div className="mt-3 flex gap-4 text-sm text-muted-foreground">
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">{SIZE_LABEL[a.size]}</span>
                <span className="flex items-center gap-1"><BedDouble className="size-4" />{a.bedrooms}</span>
                <span className="flex items-center gap-1"><Bath className="size-4" />{a.bathrooms}</span>
              </div>
            </div>
          </Link>
        ))}
        {data.length === 0 && <p className="text-sm text-muted-foreground">Nenhum apartamento cadastrado.</p>}
      </div>
    </>
  );
}

