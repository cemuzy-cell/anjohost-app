import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Plus, Search, Users, MapPin } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import type { Acomodacao } from "@/modules/inventario/lib/acomodacoes";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { Foto } from "@/modules/inventario/components/Foto";

export const Route = createFileRoute("/inventario/")({
  head: () => ({
    meta: [
      { title: "Acomodações — Anjo Host" },
      { name: "description", content: "Inventário das acomodações Anjo Host: fotos, textos, links e acessos." },
      { property: "og:title", content: "Acomodações — Anjo Host" },
      { property: "og:description", content: "Inventário das acomodações Anjo Host: fotos, textos, links e acessos." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Lista />
    </RequireAuth>
  ),
});

function Lista() {
  const [busca, setBusca] = useState("");
  const [bairro, setBairro] = useState("Todos");
  const navigate = useNavigate();
  const { data = [], isLoading } = useQuery({
    queryKey: ["acomodacoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("acomodacoes")
        .select("id,apelido,bairro,nome,predio,endereco,guests,fotos,ordem")
        .eq("em_distrato", false)
        .order("ordem");
      if (error) throw error;
      return data as Pick<Acomodacao, "id" | "apelido" | "bairro" | "nome" | "predio" | "endereco" | "guests" | "fotos" | "ordem">[];
    },
  });

  const bairros = useMemo(() => {
    const c = new Map<string, number>();
    data.forEach((a) => c.set(a.bairro, (c.get(a.bairro) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);

  const filtradas = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return data.filter(
      (a) =>
        (bairro === "Todos" || a.bairro === bairro) &&
        (!q || [a.apelido, a.nome, a.predio, a.endereco].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [data, busca, bairro]);

  async function nova() {
    const { data: row, error } = await supabase
      .from("acomodacoes")
      .insert({ nome: "Nova acomodação", bairro: bairro === "Todos" ? "Copacabana" : bairro })
      .select("id")
      .single();
    if (error) { toast.error("Não foi possível criar"); return; }
    const { data: s } = await supabase.auth.getSession();
    const d = new Date();
    await supabase.from("vistorias").insert({
      acomodacao_id: row.id, categoria: "implantacao", tipo: "Implantação",
      data: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      hora: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
      supervisor: s.session?.user.email ?? null,
    });
    toast.success("Acomodação criada — checklist de implantação aberto em Vistoria");
    navigate({ to: "/inventario/acomodacao/$id", params: { id: row.id } });
  }

  return (
    <div className="min-h-screen">
      <AppHeader>
        <div className="relative mx-auto max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar apelido, nome, endereço…"
            className="w-full rounded-full border border-ink-muted/30 bg-ink py-2 pl-9 pr-4 text-sm text-ink-foreground placeholder:text-ink-muted focus:border-brand focus:outline-none"
          />
        </div>
      </AppHeader>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Acomodações</h1>
            <p className="text-sm text-muted-foreground">{filtradas.length} de {data.length}</p>
          </div>
          <button
            onClick={nova}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nova
          </button>
        </div>

        <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1">
          {[["Todos", data.length] as [string, number], ...bairros].map(([b, n]) => (
            <button
              key={b}
              onClick={() => setBairro(b)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition ${
                bairro === b ? "border-ink bg-ink text-ink-foreground" : "border-border bg-card hover:border-brand"
              }`}
            >
              {b} <span className={bairro === b ? "text-brand" : "text-muted-foreground"}>{n}</span>
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtradas.map((a) => (
              <Link
                key={a.id}
                to="/inventario/acomodacao/$id"
                params={{ id: a.id }}
                className="group overflow-hidden rounded-xl border bg-card transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lg"
              >
                <div className="relative">
                  <Foto src={a.fotos[0]} className="aspect-[16/9] w-full" />
                  <span className="absolute left-3 top-3 rounded-md bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground">
                    {a.apelido || "—"}
                  </span>
                </div>
                <div className="space-y-1.5 p-4">
                  <h2 className="line-clamp-2 font-medium leading-snug">{a.nome.split("\n")[0]}</h2>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{a.endereco || a.bairro}</span>
                  </p>
                  {a.guests && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" /> {a.guests} hóspedes
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
