import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, ClipboardCheck, Hammer, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { agoraHora, diasDesde, DIAS_LIMITE, fmtData, hojeISO, statusVistoria } from "@/modules/inventario/lib/vistoria";

export const Route = createFileRoute("/inventario/vistoria/")({
  head: () => ({
    meta: [
      { title: "Implantação e Vistoria — Anjo Host" },
      { name: "description", content: "Painel de vistorias mensais e implantações das acomodações Anjo Host." },
      { property: "og:title", content: "Implantação e Vistoria — Anjo Host" },
      { property: "og:description", content: "Painel de vistorias mensais e implantações das acomodações Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Painel />
    </RequireAuth>
  ),
});

const ROTULO = { nunca: "Nunca vistoriado", atrasada: "Atrasada", vencendo: "Vence em breve", em_dia: "Em dia" } as const;
const COR = {
  nunca: "bg-destructive/15 text-destructive",
  atrasada: "bg-destructive/15 text-destructive",
  vencendo: "bg-brand/20 text-foreground",
  em_dia: "bg-secondary text-foreground",
} as const;

function Painel() {
  const navigate = useNavigate();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "pendentes" | "em_dia">("pendentes");

  const { data: acs = [] } = useQuery({
    queryKey: ["vist-acs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("acomodacoes").select("id,apelido,nome,bairro").eq("em_distrato", false).order("ordem");
      if (error) throw error;
      return data;
    },
  });
  const { data: vists = [], isLoading } = useQuery({
    queryKey: ["vistorias"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vistorias")
        .select("id,acomodacao_id,categoria,tipo,data,supervisor,resultado,finalizada")
        .order("data", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });

  const linhas = useMemo(() => {
    const ult = new Map<string, (typeof vists)[number]>();
    vists.forEach((v) => { if (v.categoria === "vistoria" && v.finalizada && !ult.has(v.acomodacao_id)) ult.set(v.acomodacao_id, v); });
    return acs.map((a) => {
      const v = ult.get(a.id);
      const dias = diasDesde(v?.data);
      return { ...a, ultima: v, dias, status: statusVistoria(dias) };
    }).sort((x, y) => (y.dias ?? 9999) - (x.dias ?? 9999));
  }, [acs, vists]);

  const cont = useMemo(() => {
    const c = { nunca: 0, atrasada: 0, vencendo: 0, em_dia: 0 };
    linhas.forEach((l) => c[l.status]++);
    return c;
  }, [linhas]);

  const mes = hojeISO().slice(0, 7);
  const doMes = vists.filter((v) => v.finalizada && v.data.startsWith(mes));
  const rascunhos = vists.filter((v) => !v.finalizada);
  const implantacoes = vists.filter((v) => v.categoria === "implantacao" && v.finalizada);
  const pendentes = cont.nunca + cont.atrasada;
  const pct = linhas.length ? Math.round((cont.em_dia + cont.vencendo) / linhas.length * 100) : 0;

  const visiveis = linhas.filter((l) => {
    const q = busca.toLowerCase();
    if (q && ![l.apelido, l.nome, l.bairro].some((s) => s?.toLowerCase().includes(q))) return false;
    if (filtro === "pendentes") return l.status !== "em_dia";
    if (filtro === "em_dia") return l.status === "em_dia" || l.status === "vencendo";
    return true;
  });

  async function nova(acomodacao_id: string, categoria: "vistoria" | "implantacao") {
    const { data: s } = await supabase.auth.getSession();
    const { data, error } = await supabase
      .from("vistorias")
      .insert({
        acomodacao_id, categoria, data: hojeISO(), hora: agoraHora(),
        tipo: categoria === "implantacao" ? "Implantação" : "Periódica",
        supervisor: s.session?.user.email ?? null,
      })
      .select("id").single();
    if (error) { toast.error("Não foi possível criar"); return; }
    navigate({ to: "/inventario/vistoria/$id", params: { id: data.id } });
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Implantação e Vistoria</h1>
          <p className="text-sm text-muted-foreground">Todo apartamento deve ser vistoriado ao menos uma vez a cada {DIAS_LIMITE} dias.</p>
        </div>

        {rascunhos.length > 0 && (
          <div className="rounded-xl border border-brand/50 bg-brand/10 p-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-brand" /> {rascunhos.length} ficha(s) não finalizada(s) — pendentes de preenchimento</p>
            <div className="flex flex-wrap gap-2">
              {rascunhos.map((v) => (
                <Link key={v.id} to="/inventario/vistoria/$id" params={{ id: v.id }} className="rounded-full border bg-card px-3 py-1 text-xs hover:border-brand">
                  {acs.find((a) => a.id === v.acomodacao_id)?.apelido || "—"} · {v.categoria === "implantacao" ? "Implantação" : "Vistoria"} · {fmtData(v.data)}
                </Link>
              ))}
            </div>
          </div>
        )}

        {pendentes > 0 && !isLoading && (
          <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="text-sm">
              <p className="font-semibold">{pendentes} apartamento(s) sem vistoria no último mês</p>
              <p className="text-muted-foreground">{cont.atrasada} atrasado(s) e {cont.nunca} nunca vistoriado(s). {cont.vencendo > 0 && `Mais ${cont.vencendo} vencem nos próximos 5 dias.`}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi icon={CheckCircle2} label="Em dia" valor={cont.em_dia} />
          <Kpi icon={Clock} label="Vencem em 5 dias" valor={cont.vencendo} />
          <Kpi icon={AlertTriangle} label="Atrasadas / nunca" valor={pendentes} destaque />
          <Kpi icon={ClipboardCheck} label="Vistorias este mês" valor={doMes.filter((v) => v.categoria === "vistoria").length} />
          <Kpi icon={Hammer} label="Implantações" valor={implantacoes.length} />
        </div>

        <div className="rounded-xl border bg-card p-4">
          <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Cobertura mensal</span><span className="font-semibold">{pct}%</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-brand" style={{ width: `${pct}%` }} /></div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar acomodação…" className="w-full rounded-full border bg-background py-1.5 pl-9 pr-3 text-sm focus:border-brand focus:outline-none" />
              </div>
              {(["pendentes", "em_dia", "todos"] as const).map((f) => (
                <button key={f} onClick={() => setFiltro(f)} className={`rounded-full border px-3 py-1 text-sm ${filtro === f ? "border-foreground bg-foreground text-background" : "hover:border-brand"}`}>
                  {f === "pendentes" ? "Pendentes" : f === "em_dia" ? "Em dia" : "Todos"}
                </button>
              ))}
            </div>
            <ul className="max-h-[640px] divide-y overflow-y-auto">
              {visiveis.map((l) => (
                <li key={l.id} className="flex items-center gap-3 p-3">
                  <span className="w-14 shrink-0 rounded bg-brand px-1.5 py-0.5 text-center text-xs font-semibold text-brand-foreground">{l.apelido || "—"}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.nome.split("\n")[0]}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.ultima ? `Última: ${fmtData(l.ultima.data)} · há ${l.dias} dia(s)` : "Sem vistoria registrada"}
                    </p>
                  </div>
                  <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-medium sm:inline ${COR[l.status]}`}>{ROTULO[l.status]}</span>
                  <button onClick={() => nova(l.id, "vistoria")} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-3 py-1 text-xs font-medium text-brand-foreground hover:opacity-90"><Plus className="h-3 w-3" /> Vistoria</button>
                </li>
              ))}
              {visiveis.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Nada por aqui.</li>}
            </ul>
          </section>

          <section className="rounded-xl border bg-card">
            <h2 className="border-b p-3 text-sm font-semibold">Registros recentes</h2>
            <ul className="max-h-[640px] divide-y overflow-y-auto">
              {vists.slice(0, 40).map((v) => {
                const a = acs.find((x) => x.id === v.acomodacao_id);
                return (
                  <li key={v.id}>
                    <Link to="/inventario/vistoria/$id" params={{ id: v.id }} className="block p-3 hover:bg-secondary/60">
                      <p className="text-sm font-medium">{a?.apelido || "—"} · {v.categoria === "implantacao" ? "Implantação" : v.tipo}</p>
                      <p className="text-xs text-muted-foreground">{fmtData(v.data)} · {v.finalizada ? (v.resultado || "Finalizada") : <span className="font-semibold text-destructive">Pendente de preenchimento</span>}</p>
                    </Link>
                  </li>
                );
              })}
              {vists.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Nenhum registro ainda.</li>}
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}

function Kpi({ icon: Icon, label, valor, destaque }: { icon: React.ElementType; label: string; valor: number; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque && valor > 0 ? "border-destructive/40 bg-destructive/10" : "bg-card"}`}>
      <Icon className={`mb-2 h-5 w-5 ${destaque && valor > 0 ? "text-destructive" : "text-brand"}`} />
      <p className="text-2xl font-semibold">{valor}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
