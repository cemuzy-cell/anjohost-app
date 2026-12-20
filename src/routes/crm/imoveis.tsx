import { createFileRoute, Link } from "@tanstack/react-router";
import { RodapeAnjohost } from "@/modules/crm/components/rodape-anjohost";
import { useState } from "react";
import { BedDouble, MapPin, Ruler } from "lucide-react";
import { listarVitrine } from "@/modules/crm/lib/vitrine.functions";
import { MODALIDADES } from "@/modules/crm/lib/modalidades";
import { ENERGIA_ASSINATURA, resumoPreco } from "@/modules/crm/lib/assinatura";
import logo from "@/assets/anjohost-logo.svg";

const brl = (v: number | null) => (v == null ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const T = "Imóveis Anjo Host — Venda, locação e aluguel por assinatura";
const D = "Encontre imóveis à venda, para locação tradicional e aluguel por assinatura com a Anjo Host.";

export const Route = createFileRoute("/crm/imoveis")({
  loader: () => listarVitrine(),
  head: () => ({
    meta: [
      { title: T }, { name: "description", content: D },
      { property: "og:title", content: T }, { property: "og:description", content: D },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: () => <div className="p-10 text-center text-muted-foreground">Não foi possível carregar os imóveis.</div>,
  component: Vitrine,
});

function Vitrine() {
  const itens = Route.useLoaderData() as Awaited<ReturnType<typeof listarVitrine>>;
  const [filtro, setFiltro] = useState<string>("todos");
  const [uf, setUf] = useState(""); const [cidade, setCidade] = useState(""); const [bairro, setBairro] = useState("");
  const [cond, setCond] = useState(""); const [min, setMin] = useState(""); const [max, setMax] = useState("");
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const estados = uniq(itens.map((i) => i.estado));
  const cidades = uniq(itens.filter((i) => !uf || i.estado === uf).map((i) => i.cidade));
  const bairros = uniq(itens.filter((i) => (!uf || i.estado === uf) && (!cidade || i.cidade === cidade)).map((i) => i.bairro));
  const preco = (i: (typeof itens)[number]) => {
    if (i.modalidade !== "assinatura") return i.valor;
    const vs = i.valores_mensais.filter((v) => v != null).map(Number);
    return vs.length ? Math.min(...vs) : null;
  };
  const n = (s: string) => (s.replace(/\D/g, "") ? Number(s.replace(/\D/g, "")) : null);
  const vMin = n(min), vMax = n(max);
  const filtrados = itens.filter((i) => (!uf || i.estado === uf) && (!cidade || i.cidade === cidade) && (!bairro || i.bairro === bairro)
    && (!cond || i.condicao === cond) && (vMin == null || (preco(i) ?? -1) >= vMin) && (vMax == null || (preco(i) ?? Infinity) <= vMax));
  const sel = "h-10 rounded-md border bg-background px-3 text-sm";
  const grupos = MODALIDADES.filter((m) => filtro === "todos" || m.value === filtro)
    .map((m) => ({ m, lista: filtrados.filter((i) => i.modalidade === m.value) }))
    .filter((g) => g.lista.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card px-6 py-4"><img src={logo} alt="Anjo Host" className="object-contain h-8" /></header>
      <section className="bg-sidebar px-6 py-14 text-center text-sidebar-foreground">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">Anjo Host Imóveis</p>
        <h1 className="mx-auto mt-3 max-w-2xl font-display text-4xl font-semibold sm:text-5xl">O imóvel certo, do jeito que você precisa</h1>
        <p className="mx-auto mt-4 max-w-xl opacity-80">Venda, locação tradicional e aluguel por assinatura — tudo em um só lugar.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {[{ value: "todos", label: "Todos" }, ...MODALIDADES].map((m) => (
            <button key={m.value} onClick={() => setFiltro(m.value)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition ${filtro === m.value ? "border-primary bg-primary text-primary-foreground" : "border-sidebar-border hover:border-primary"}`}>
              {m.label}
            </button>
          ))}
        </div>
      </section>
      <main className="mx-auto max-w-6xl space-y-12 p-6">
        <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6">
          <select aria-label="Estado" className={sel} value={uf} onChange={(e) => { setUf(e.target.value); setCidade(""); setBairro(""); }}><option value="">Todos os estados</option>{estados.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Cidade" className={sel} value={cidade} onChange={(e) => { setCidade(e.target.value); setBairro(""); }}><option value="">Todas as cidades</option>{cidades.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Bairro" className={sel} value={bairro} onChange={(e) => setBairro(e.target.value)}><option value="">Todos os bairros</option>{bairros.map((x) => <option key={x}>{x}</option>)}</select>
          <select aria-label="Condição" className={sel} value={cond} onChange={(e) => setCond(e.target.value)}><option value="">Lançamentos e usados</option><option value="lancamento">Lançamentos</option><option value="usado">Usados</option></select>
          <input aria-label="Valor mínimo" inputMode="numeric" placeholder="Valor mín. (R$)" className={sel} value={min} onChange={(e) => setMin(e.target.value)} />
          <input aria-label="Valor máximo" inputMode="numeric" placeholder="Valor máx. (R$)" className={sel} value={max} onChange={(e) => setMax(e.target.value)} />
        </div>
        {grupos.length === 0 && <p className="py-10 text-center text-muted-foreground">Nenhum imóvel encontrado com esses filtros.</p>}
        {grupos.map(({ m, lista }) => (
          <section key={m.value}>
            <h2 className="mb-4 border-l-4 border-primary pl-3 font-display text-2xl font-semibold">{m.titulo} <span className="text-base font-normal text-muted-foreground">({lista.length})</span></h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((a) => (
                <Link key={a.id} to="/crm/imovel/$id" params={{ id: a.id }} className="group overflow-hidden rounded-xl border bg-card shadow-sm transition hover:shadow-md">
                  {a.capa ? <img src={a.capa} alt={a.titulo} className="aspect-video w-full object-cover transition group-hover:scale-105" /> : <div className="aspect-video bg-muted" />}
                  <div className="p-4">
                    <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium uppercase text-accent-foreground">{a.tipo_imovel}</span>
                    {a.condicao === "lancamento" && <span className="ml-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium uppercase text-primary-foreground">Lançamento</span>}
                    <p className="mt-2 font-semibold leading-tight">{a.titulo}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{a.bairro} · {a.cidade}/{a.estado}</p>
                    <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
                      {a.quartos != null && <span className="flex items-center gap-1"><BedDouble className="h-3 w-3" />{a.quartos} qts</span>}
                      {a.area != null && <span className="flex items-center gap-1"><Ruler className="h-3 w-3" />{a.area} m²</span>}
                    </div>
                    <p className="mt-2 font-display text-xl font-semibold text-primary">{resumoPreco(a.modalidade, a.valores_mensais, a.valor)}</p>
                    {a.modalidade === "assinatura" && <p className="mt-1 text-xs text-muted-foreground">{ENERGIA_ASSINATURA}</p>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
      <RodapeAnjohost />
    </div>
  );
}
