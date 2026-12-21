import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDownRight, ArrowUpRight, Download, Info, Loader2, Printer } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, todayKey } from "@/modules/reservas/lib/dates";
import { channelInfo } from "@/modules/reservas/lib/db";
import { analisar, diasEntre, periodoAnterior, presets, somarDias, variacao, type Base } from "@/modules/financeiro/lib/analitica";
import { carregarAnalitica } from "@/modules/financeiro/lib/data";

export const Route = createFileRoute("/financeiro/analitica")({
  head: () => ({ meta: [{ title: "Analítica · Financeiro · Anjo Host" }] }),
  component: AnaliticaPage,
});

type Dados = Awaited<ReturnType<typeof carregarAnalitica>>;

const CORES = ["#1F3A5F", "#D3A85B", "#2F8F5B", "#8C6BB1", "#C8553D", "#4A90A4", "#9AA5B1"];
const br = (k: string) => k.split("-").reverse().join("/");
const pct = (n: number) => `${n.toLocaleString(locale(), { maximumFractionDigits: 0 })}%`;
const num = (n: number, d = 1) => n.toLocaleString(locale(), { maximumFractionDigits: d });

function AnaliticaPage() {
  const hoje = todayKey();
  const lista = useMemo(() => presets(hoje), [hoje]);
  const [preset, setPreset] = useState("30d");
  const [de, setDe] = useState(lista[1]!.de);
  const [ate, setAte] = useState(lista[1]!.ate); // exclusivo
  const [base, setBase] = useState<Base>("noites");
  const [imovel, setImovel] = useState("todos");
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);

  const anterior = useMemo(() => periodoAnterior(de, ate), [de, ate]);

  useEffect(() => {
    if (diasEntre(de, ate) <= 0) return;
    setCarregando(true);
    carregarAnalitica(anterior.de, ate)
      .then(setDados)
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Não foi possível carregar a analítica."))
      .finally(() => setCarregando(false));
  }, [anterior.de, ate, de]);

  const calc = useMemo(() => {
    if (!dados) return null;
    const ims = imovel === "todos" ? dados.imoveis : dados.imoveis.filter((i) => i.id === imovel);
    return {
      atual: analisar(de, ate, base, ims, dados.reservas, dados.extras, dados.comissao),
      antes: analisar(anterior.de, anterior.ate, base, ims, dados.reservas, dados.extras, dados.comissao),
    };
  }, [dados, de, ate, base, imovel, anterior]);

  function escolher(id: string) {
    const p = lista.find((x) => x.id === id);
    setPreset(id);
    if (p) {
      setDe(p.de);
      setAte(p.ate);
    }
  }

  function baixarCsv() {
    if (!calc) return;
    const cols = ["Imóvel", "Receita", "Diárias", "Noites", "Ocupação %", "Diária média", "RevPAR", "Taxa de administração", "Reservas"];
    const fmt = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
    const linhas = [cols.join(";"), ...calc.atual.porImovel.map((l) => [`"${l.nome.replace(/"/g, '""')}"`, fmt(l.receita), fmt(l.diarias), l.noites, fmt(l.ocupacao), fmt(l.diariaMedia), fmt(l.revpar), fmt(l.taxaAdm), l.reservas].join(";"))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `analitica-${de}-a-${somarDias(ate, -1)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const i = calc?.atual.indicadores;
  const p = calc?.antes.indicadores;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Financeiro</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Analítica</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {br(de)} a {br(somarDias(ate, -1))} · comparado a {br(anterior.de)}–{br(somarDias(anterior.ate, -1))} · {base === "noites" ? "noites contadas nas datas em que acontecem" : "reservas contadas na data de saída"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={baixarCsv} disabled={!calc}><Download className="h-4 w-4" /> CSV</Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => window.print()} disabled={!calc}><Printer className="h-4 w-4" /> Relatório</Button>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 print:hidden">
        <select value={preset} onChange={(e) => escolher(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
          {lista.map((x) => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
          <option value="custom">Personalizado</option>
        </select>
        <Input type="date" className="h-9 w-40" value={de} onChange={(e) => { setPreset("custom"); setDe(e.target.value); }} />
        <span className="text-sm text-muted-foreground">até</span>
        <Input type="date" className="h-9 w-40" value={somarDias(ate, -1)} onChange={(e) => { setPreset("custom"); setAte(somarDias(e.target.value, 1)); }} />
        <select value={imovel} onChange={(e) => setImovel(e.target.value)} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">
          <option value="todos">Todos os imóveis</option>
          {dados?.imoveis.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <div className="ml-auto flex rounded-lg bg-secondary p-0.5 text-sm">
          {([["noites", "Por noite"], ["saida", "Por saída"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setBase(k)} className={"rounded-md px-3 py-1 " + (base === k ? "bg-card shadow-sm" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
      </div>

      {!calc || !i || !p ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Carregando…</div>
      ) : (
        <div className={"space-y-5 transition-opacity " + (carregando ? "opacity-60" : "")}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi rotulo="Receita" valor={brl(i.receita)} atual={i.receita} antes={p.receita} dica="Diárias + limpeza + extras aceitos ou pagos." />
            <Kpi rotulo="Taxa de administração" valor={brl(i.taxaAdm)} atual={i.taxaAdm} antes={p.taxaAdm} dica="Percentual de cada imóvel sobre as diárias líquidas de comissão de canal." />
            <Kpi rotulo="Diária média" valor={brl(i.diariaMedia)} atual={i.diariaMedia} antes={p.diariaMedia} dica="Diárias ÷ noites vendidas (sem limpeza)." />
            <Kpi rotulo="RevPAR" valor={brl(i.revpar)} atual={i.revpar} antes={p.revpar} dica="Receita de diárias por noite disponível: diárias ÷ (dias × imóveis)." />
            <Kpi rotulo="Ocupação" valor={pct(i.ocupacao)} atual={i.ocupacao} antes={p.ocupacao} dica={`${i.noites} de ${i.noitesDisponiveis} noites disponíveis.`} />
            <Kpi rotulo="Reservas" valor={String(i.reservas)} atual={i.reservas} antes={p.reservas} dica={base === "noites" ? "Entradas no período." : "Saídas no período."} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
            <section className="rounded-2xl border border-border bg-card">
              <Tabs defaultValue="periodo">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                  <TabsList>
                    <TabsTrigger value="periodo">Receita por período</TabsTrigger>
                    <TabsTrigger value="imovel">Por imóvel</TabsTrigger>
                  </TabsList>
                  <div className="flex gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#1F3A5F]" /> Receita</span>
                    <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#D3A85B]" /> Taxa de administração</span>
                  </div>
                </div>
                <TabsContent value="periodo" className="m-0 p-4">
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={calc.atual.serie} margin={{ left: 8, right: 8, top: 8 }}>
                        <defs>
                          <linearGradient id="gReceita" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1F3A5F" stopOpacity={0.25} /><stop offset="100%" stopColor="#1F3A5F" stopOpacity={0} /></linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="hsl(var(--border, 220 13% 91%))" />
                        <XAxis dataKey="rotulo" tickLine={false} axisLine={false} fontSize={11} minTickGap={16} />
                        <YAxis tickLine={false} axisLine={false} fontSize={11} width={64} tickFormatter={(v: number) => (v >= 1000 ? `R$ ${num(v / 1000, 0)} mil` : `R$ ${v}`)} />
                        <Tooltip formatter={(v: number, n: string) => [brl(v), n === "receita" ? "Receita" : "Taxa de administração"]} labelFormatter={(l: string) => (calc.atual.granularidade === "semana" ? `Semana de ${l}` : l)} />
                        <Area type="monotone" dataKey="receita" stroke="#1F3A5F" strokeWidth={2} fill="url(#gReceita)" />
                        <Area type="monotone" dataKey="taxaAdm" stroke="#D3A85B" strokeWidth={2} fill="transparent" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </TabsContent>
                <TabsContent value="imovel" className="m-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-left text-xs text-muted-foreground">
                        <tr className="border-b border-border">
                          <th className="px-4 py-2 font-medium">Imóvel</th>
                          <th className="px-3 py-2 text-right font-medium">Receita</th>
                          <th className="px-3 py-2 text-right font-medium">Noites</th>
                          <th className="px-3 py-2 font-medium">Ocupação</th>
                          <th className="px-3 py-2 text-right font-medium">Diária média</th>
                          <th className="px-3 py-2 text-right font-medium">RevPAR</th>
                          <th className="px-4 py-2 text-right font-medium">Taxa adm.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calc.atual.porImovel.map((l) => (
                          <tr key={l.id} className="border-b border-border/60 last:border-0">
                            <td className="px-4 py-2 font-medium">{l.nome}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{brl(l.receita)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{l.noites}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2"><div className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-[#1F3A5F]" style={{ width: `${l.ocupacao}%` }} /></div><span className="tabular-nums text-xs">{pct(l.ocupacao)}</span></div>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{brl(l.diariaMedia)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{brl(l.revpar)}</td>
                            <td className="px-4 py-2 text-right tabular-nums">{brl(l.taxaAdm)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </TabsContent>
              </Tabs>
            </section>

            <div className="space-y-5">
              <Rosca titulo="Receita por canal" fatias={calc.atual.porCanal.map((f) => ({ nome: channelInfo(f.chave).label, valor: f.valor }))} />
              <Rosca titulo="Receita por item" fatias={calc.atual.porItem.map((f) => ({ nome: f.chave, valor: f.valor }))} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Mini rotulo="Estadia média" valor={`${num(i.estadiaMedia)} noite(s)`} />
            <Mini rotulo="Antecedência média" valor={`${num(i.antecedenciaMedia, 0)} dia(s)`} />
            <Mini rotulo="Cancelamentos" valor={`${i.cancelamentos} (${pct(i.taxaCancelamento)})`} />
            <Mini rotulo="Comissões de canal (estimada)" valor={brl(i.comissaoCanal)} />
          </div>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Valores das reservas confirmadas. Comissões de canal usam os percentuais da aba Taxas do Financeiro; limpeza usa a taxa cadastrada em cada imóvel.</p>
        </div>
      )}
    </main>
  );
}

function Kpi({ rotulo, valor, atual, antes, dica }: { rotulo: string; valor: string; atual: number; antes: number; dica: string }) {
  const v = variacao(atual, antes);
  return (
    <div className="rounded-2xl border border-border bg-card p-4" title={dica}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{valor}</p>
      <p className={"mt-1 flex items-center gap-0.5 text-xs " + (v == null ? "text-muted-foreground" : v >= 0 ? "text-[#2F8F5B]" : "text-destructive")}>
        {v == null ? "sem base anterior" : <>{v >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{num(Math.abs(v), 0)}% vs. anterior</>}
      </p>
    </div>
  );
}

function Mini({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="mt-0.5 font-medium tabular-nums">{valor}</p>
    </div>
  );
}

function Rosca({ titulo, fatias }: { titulo: string; fatias: { nome: string; valor: number }[] }) {
  const total = fatias.reduce((s, f) => s + f.valor, 0);
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-display text-base font-semibold">{titulo}</h2>
      {!total ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Sem receita no período.</p>
      ) : (
        <div className="mt-2 flex items-center gap-4">
          <div className="h-32 w-32 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={fatias} dataKey="valor" nameKey="nome" innerRadius="62%" outerRadius="100%" stroke="none" paddingAngle={1}>
                  {fatias.map((_, j) => <Cell key={j} fill={CORES[j % CORES.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => brl(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
            {fatias.map((f, j) => (
              <li key={f.nome} className="flex items-center gap-2">
                <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CORES[j % CORES.length] }} />
                <span className="truncate">{f.nome}</span>
                <span className="ml-auto tabular-nums text-muted-foreground">{pct((f.valor / total) * 100)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
