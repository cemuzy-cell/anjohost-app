import { locale } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MapPin, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { Foto } from "@/modules/inventario/components/Foto";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";

export const Route = createFileRoute("/inventario/distrato")({
  head: () => ({
    meta: [
      { title: "Distrato — Anjo Host" },
      { name: "description", content: "Acomodações Anjo Host em distrato." },
      { property: "og:title", content: "Distrato — Anjo Host" },
      { property: "og:description", content: "Acomodações Anjo Host em distrato." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Distrato />
    </RequireAuth>
  ),
});

type Row = {
  id: string;
  apelido: string | null;
  nome: string;
  bairro: string;
  endereco: string | null;
  fotos: string[];
  distrato: string | null;
  distrato_em: string | null;
};

function Distrato() {
  const [busca, setBusca] = useState("");
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["distratos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("acomodacoes")
        .select("id,apelido,nome,bairro,endereco,fotos,distrato,distrato_em")
        .eq("em_distrato", true)
        .order("distrato_em", { ascending: false });
      if (error) throw error;
      return data as Row[];
    },
  });

  const filtradas = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return data.filter((a) => !q || [a.apelido, a.nome, a.endereco, a.distrato].some((v) => v?.toLowerCase().includes(q)));
  }, [data, busca]);

  async function voltar(id: string) {
    const { error } = await supabase.from("acomodacoes").update({ em_distrato: false, distrato_em: null }).eq("id", id);
    if (error) {
      toast.error("Erro ao voltar");
      return;
    }
    qc.invalidateQueries({ queryKey: ["distratos"] });
    qc.invalidateQueries({ queryKey: ["acomodacoes"] });
    qc.invalidateQueries({ queryKey: ["acomodacao", id] });
    toast.success("Voltou para Acomodações");
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Distrato</h1>
            <p className="text-sm text-muted-foreground">{data.length} acomodações em distrato</p>
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : filtradas.length === 0 ? (
          <p className="mt-12 text-center text-muted-foreground">
            Nenhuma acomodação em distrato. Use o botão "Enviar para distrato" dentro da acomodação.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtradas.map((a) => (
              <div key={a.id} className="overflow-hidden rounded-xl border bg-card">
                <Link to="/inventario/acomodacao/$id" params={{ id: a.id }} className="block transition hover:opacity-90">
                  <div className="relative">
                    <Foto src={a.fotos[0]} className="aspect-[16/9] w-full grayscale" />
                    <span className="absolute left-3 top-3 rounded-md bg-ink px-2 py-0.5 text-xs font-semibold text-ink-foreground">
                      {a.apelido || "—"}
                    </span>
                  </div>
                  <div className="space-y-1.5 p-4 pb-2">
                    <h2 className="line-clamp-2 font-medium leading-snug">{a.nome.split("\n")[0]}</h2>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{a.endereco || a.bairro}</span>
                    </p>
                    {a.distrato_em && (
                      <p className="text-xs text-muted-foreground">
                        Em distrato desde {new Date(a.distrato_em).toLocaleDateString(locale())}
                      </p>
                    )}
                  </div>
                </Link>
                <div className="px-4 pb-4">
                  <Button size="sm" variant="outline" onClick={() => voltar(a.id)}>
                    <Undo2 className="h-4 w-4" /> Voltar para acomodações
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
