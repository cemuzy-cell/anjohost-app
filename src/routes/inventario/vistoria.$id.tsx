import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import type { Json } from "@/modules/inventario/integrations/supabase/types";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import {
  GRUPOS_IMPLANTACAO, GRUPOS_VISTORIA, RESULTADOS, RESULTADOS_IMPLANTACAO, TIPOS_VISTORIA,
  type Avaria, type Grupo, type ItemValor,
} from "@/modules/inventario/lib/vistoria";

export const Route = createFileRoute("/inventario/vistoria/$id")({
  head: () => ({
    meta: [
      { title: "Ficha de vistoria — Anjo Host" },
      { name: "description", content: "Checklist de vistoria e implantação de apartamento Anjo Host." },
      { property: "og:title", content: "Ficha de vistoria — Anjo Host" },
      { property: "og:description", content: "Checklist de vistoria e implantação de apartamento Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Ficha />
    </RequireAuth>
  ),
});

type Form = {
  tipo: string; data: string; hora: string; supervisor: string; equipe: string;
  itens: Record<string, ItemValor>; avarias: Avaria[]; observacoes: string; resultado: string;
};

function Ficha() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: v } = useQuery({
    queryKey: ["vistoria", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("vistorias").select("*, acomodacoes(apelido,nome)").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });
  const [f, setF] = useState<Form | null>(null);
  useEffect(() => {
    if (v && !f)
      setF({
        tipo: v.tipo, data: v.data, hora: v.hora ?? "", supervisor: v.supervisor ?? "", equipe: v.equipe ?? "",
        itens: (v.itens as Record<string, ItemValor>) ?? {}, avarias: (v.avarias as Avaria[]) ?? [],
        observacoes: v.observacoes ?? "", resultado: v.resultado ?? "",
      });
  }, [v, f]);

  if (!v || !f) return <div className="min-h-screen"><AppHeader /><p className="p-6 text-muted-foreground">Carregando…</p></div>;

  const impl = v.categoria === "implantacao";
  const grupos = impl ? GRUPOS_IMPLANTACAO : GRUPOS_VISTORIA;
  const set = (p: Partial<Form>) => setF({ ...f, ...p });
  const setItem = (k: string, p: ItemValor) => set({ itens: { ...f.itens, [k]: { ...f.itens[k], ...p } } });

  const finalizada = v.finalizada;
  const totalItens = grupos.reduce((n, g) => n + g.itens.length, 0);
  const totalFeitos = grupos.reduce((n, g) => n + g.itens.filter((i) => f.itens[`${g.titulo}::${i}`]?.st).length, 0);

  async function salvar(fin?: boolean) {
    const extra = fin === undefined ? {} : { finalizada: fin, finalizada_em: fin ? new Date().toISOString() : null };
    const { error } = await supabase.from("vistorias").update({
      tipo: f!.tipo, data: f!.data, hora: f!.hora, supervisor: f!.supervisor, equipe: f!.equipe,
      itens: f!.itens as unknown as Json, avarias: f!.avarias as unknown as Json, observacoes: f!.observacoes, resultado: f!.resultado || null,
      ...extra,
    }).eq("id", id);
    if (error) { toast.error("Erro ao salvar"); return; }
    qc.invalidateQueries({ queryKey: ["vistorias"] });
    qc.invalidateQueries({ queryKey: ["vistoria", id] });
    toast.success(fin === true ? "Vistoria finalizada" : fin === false ? "Reaberta — voltou para pendente" : "Rascunho salvo");
  }
  async function finalizar() {
    if (!f!.resultado) { toast.error("Escolha o resultado antes de finalizar"); return; }
    if (!f!.supervisor.trim()) { toast.error("Preencha o supervisor(a)"); return; }
    const faltam = totalItens - totalFeitos;
    if (faltam > 0 && !confirm(`Ainda faltam ${faltam} itens sem marcação. Finalizar mesmo assim?`)) return;
    await salvar(true);
  }
  async function excluir() {
    if (!confirm("Excluir este registro?")) return;
    await supabase.from("vistorias").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["vistorias"] });
    navigate({ to: "/inventario/vistoria" });
  }

  const ac = v.acomodacoes as { apelido: string; nome: string } | null;
  const inp = "w-full rounded-lg border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none";

  return (
    <div className="min-h-screen pb-24">
      <div className="print:hidden"><AppHeader /></div>
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/inventario/vistoria" className="print:hidden rounded-full border p-2 hover:border-brand"><ArrowLeft className="h-4 w-4" /></Link>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">{impl ? "Implantação do imóvel" : "Checklist de vistoria"}</p>
            <h1 className="text-2xl font-semibold">{ac?.apelido} — {ac?.nome.split("\n")[0]}</h1>
          </div>
          <button onClick={() => window.print()} className="print:hidden inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm hover:border-brand"><Printer className="h-4 w-4" /> Imprimir</button>
          <button onClick={excluir} className="print:hidden rounded-full border p-2 text-destructive hover:border-destructive"><Trash2 className="h-4 w-4" /></button>
        </div>

        <section className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
          <L t="Data"><input type="date" className={inp} value={f.data} onChange={(e) => set({ data: e.target.value })} /></L>
          <L t="Hora"><input type="time" className={inp} value={f.hora} onChange={(e) => set({ hora: e.target.value })} /></L>
          <L t="Supervisor(a)"><input className={inp} value={f.supervisor} onChange={(e) => set({ supervisor: e.target.value })} /></L>
          <L t={impl ? "Responsável montagem" : "Equipe limpeza"}><input className={inp} value={f.equipe} onChange={(e) => set({ equipe: e.target.value })} /></L>
          {!impl && (
            <div className="sm:col-span-2 lg:col-span-4">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Tipo de vistoria</p>
              <div className="flex flex-wrap gap-2">
                {TIPOS_VISTORIA.map((t) => (
                  <button key={t} onClick={() => set({ tipo: t })} className={`rounded-full border px-3 py-1 text-sm ${f.tipo === t ? "border-brand bg-brand text-brand-foreground" : "hover:border-brand"}`}>{t}</button>
                ))}
              </div>
            </div>
          )}
        </section>

        {grupos.map((g) => <GrupoCard key={g.titulo} g={g} itens={f.itens} setItem={setItem} />)}

        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">Itens faltantes, danos ou avarias</h2>
          <div className="space-y-2">
            {f.avarias.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_2fr_110px_auto] gap-2">
                {(["item", "descricao", "valor"] as const).map((k) => (
                  <input key={k} placeholder={k === "item" ? "Item" : k === "descricao" ? "Descrição / local" : "R$"} className={inp} value={a[k]}
                    onChange={(e) => set({ avarias: f.avarias.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) })} />
                ))}
                <button onClick={() => set({ avarias: f.avarias.filter((_, j) => j !== i) })} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
              </div>
            ))}
            <button onClick={() => set({ avarias: [...f.avarias, { item: "", descricao: "", valor: "" }] })} className="print:hidden inline-flex items-center gap-1 text-sm text-brand"><Plus className="h-4 w-4" /> Adicionar</button>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-2 font-semibold">Observações gerais</h2>
          <textarea rows={4} className={inp} value={f.observacoes} onChange={(e) => set({ observacoes: e.target.value })} />
        </section>

        <section className="rounded-xl border bg-card p-4">
          <h2 className="mb-3 font-semibold">Resultado</h2>
          <div className="flex flex-wrap gap-2">
            {(impl ? RESULTADOS_IMPLANTACAO : RESULTADOS).map((r) => (
              <button key={r} onClick={() => set({ resultado: r })} className={`rounded-full border px-3 py-1.5 text-sm ${f.resultado === r ? "border-brand bg-brand text-brand-foreground" : "hover:border-brand"}`}>{r}</button>
            ))}
          </div>
        </section>
      </main>
      <div className="print:hidden fixed inset-x-0 bottom-0 border-t bg-background/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-3">
          <span className="mr-auto text-sm text-muted-foreground">
            {finalizada ? "✓ Finalizada — conta no painel" : `Pendente · ${totalFeitos}/${totalItens} itens preenchidos`}
          </span>
          {finalizada ? (
            <button onClick={() => salvar(false)} className="rounded-full border px-4 py-2 text-sm hover:border-brand">Reabrir</button>
          ) : (
            <>
              <button onClick={() => salvar()} className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm hover:border-brand"><Save className="h-4 w-4" /> Salvar rascunho</button>
              <button onClick={finalizar} className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-medium text-brand-foreground hover:opacity-90"><CheckCircle2 className="h-4 w-4" /> Finalizar</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function L({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-medium text-muted-foreground">{t}</span>{children}</label>;
}

function GrupoCard({ g, itens, setItem }: { g: Grupo; itens: Record<string, ItemValor>; setItem: (k: string, p: ItemValor) => void }) {
  const opts = g.modo === "qtd" ? (["ok", "rep"] as const) : g.modo === "func" ? (["ok", "nao"] as const) : (["ok", "falta"] as const);
  const lbl = { ok: g.modo === "check" ? "Tem" : "OK", rep: "Repor", nao: "Não", falta: "Falta" };
  const feitos = g.itens.filter((i) => itens[`${g.titulo}::${i}`]?.st).length;
  return (
    <section className="rounded-xl border bg-card">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="font-semibold">{g.titulo}</h2>
        <span className="text-xs text-muted-foreground">{feitos}/{g.itens.length}</span>
      </div>
      <div className="grid md:grid-cols-2">
        {g.itens.map((i) => {
          const k = `${g.titulo}::${i}`;
          const val = itens[k] ?? {};
          return (
            <div key={i} className="flex items-center gap-2 border-b px-3 py-2 md:odd:border-r">
              <span className="flex-1 text-sm">{i}</span>
              {g.modo === "qtd" && (
                <input inputMode="numeric" placeholder="Qtd" value={val.qtd ?? ""} onChange={(e) => setItem(k, { qtd: e.target.value })} className="w-14 rounded border bg-background px-2 py-1 text-center text-sm focus:border-brand focus:outline-none" />
              )}
              {opts.map((o) => (
                <button key={o} onClick={() => setItem(k, { st: val.st === o ? undefined : o })}
                  className={`rounded-md border px-2 py-1 text-xs font-medium ${val.st === o ? (o === "ok" ? "border-brand bg-brand text-brand-foreground" : "border-destructive bg-destructive text-destructive-foreground") : "text-muted-foreground hover:border-brand"}`}>
                  {lbl[o]}
                </button>
              ))}
              {g.modo === "func" && val.st === "nao" && (
                <input placeholder="Obs." value={val.obs ?? ""} onChange={(e) => setItem(k, { obs: e.target.value })} className="w-28 rounded border bg-background px-2 py-1 text-xs" />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
