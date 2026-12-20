import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil } from "lucide-react";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/modules/limpezas/components/AppShell";
import { ObservationsThread } from "@/modules/limpezas/components/ObservationsThread";
import { Button } from "@/modules/limpezas/components/ui/button";
import { SIZE_LABEL, brl, fmtDate, useMe } from "@/modules/limpezas/lib/app";
import { ApartmentDialog, Cover } from "@/modules/limpezas/components/ApartmentBits";

export const Route = createFileRoute("/limpezas/_authenticated/apartamentos/$id")({
  head: () => ({
    meta: [
      { title: "Apartamento — Anjo Host" },
      { name: "description", content: "Informações, histórico de limpezas e observações do apartamento." },
      { property: "og:title", content: "Apartamento — Anjo Host" },
      { property: "og:description", content: "Informações, histórico de limpezas e observações do apartamento." },
    ],
  }),
  component: ApartmentPage,
});

function ApartmentPage() {
  const { id } = Route.useParams();
  const { data: me } = useMe();
  const { data: a } = useQuery({
    queryKey: ["apartment", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("apartments").select("*, companies(name)").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });
  const { data: history = [] } = useQuery({
    queryKey: ["cleanings", "apt", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cleanings")
        .select("*")
        .eq("apartment_id", id)
        .order("scheduled_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  if (!a) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  const isSup = me?.role === "supervisor";

  return (
    <>
      <Link to="/limpezas/apartamentos" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> Apartamentos
      </Link>
      <PageHeader eyebrow={a.companies?.name ?? "Sem cliente"} title={a.name}>
        {isSup && (
          <ApartmentDialog
            initial={a}
            trigger={<Button variant="outline" className="rounded-full"><Pencil className="size-4" /> Editar</Button>}
          />
        )}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="panel overflow-hidden">
            <Cover path={a.photo_path} className="aspect-[4/3]" />
            <dl className="grid grid-cols-2 gap-3 p-5 text-sm">
              <Item k="Endereço" v={a.address} />
              <Item k="Bairro" v={a.neighborhood} />
              <Item k="Tamanho" v={SIZE_LABEL[a.size]} />
              <Item k="Quartos / banheiros" v={`${a.bedrooms} / ${a.bathrooms}`} />
              <Item k="Acesso" v={a.access_info} />
              <Item k="Wi-Fi" v={a.wifi} />
            </dl>
            {a.notes && <p className="mx-5 mb-5 rounded-xl bg-secondary p-3 text-sm">{a.notes}</p>}
          </div>
        </div>
        <div className="space-y-6 lg:col-span-7">
          <section className="panel p-5">
            <span className="eyebrow">Histórico de limpezas</span>
            <div className="mt-3 divide-y">
              {history.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma limpeza ainda.</p>}
              {history.map((c) => (
                <Link key={c.id} to="/limpezas/limpeza/$id" params={{ id: c.id }} className="flex items-center justify-between gap-3 py-2.5 hover:text-primary">
                  <span className="text-sm font-medium">{fmtDate(c.scheduled_date)} · {c.cleaning_type}</span>
                  <span className="flex items-center gap-3">
                    {(me?.role === "client" || me?.isMaster) && <span className="text-sm text-muted-foreground">{brl(c.price)}</span>}
                    <StatusBadge status={c.status} />
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <section className="panel p-5">
            <span className="eyebrow">Observações do apartamento</span>
            <div className="mt-3"><ObservationsThread apartmentId={id} /></div>
          </section>
        </div>
      </div>
    </>
  );
}

function Item({ k, v }: { k: string; v: string | null | undefined }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{k}</dt>
      <dd className="font-medium">{v || "—"}</dd>
    </div>
  );
}
