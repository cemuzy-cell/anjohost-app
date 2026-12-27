import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, todayKey } from "@/modules/reservas/lib/dates";
import { calcular, type Linha } from "@/modules/financeiro/lib/calc";
import { carregarMes } from "@/modules/financeiro/lib/data";
import { Resultado } from "@/modules/financeiro/components/Resultado";
import { Lancamentos } from "@/modules/financeiro/components/Lancamentos";
import { Taxas } from "@/modules/financeiro/components/Taxas";
import { FinanceiroHotel } from "@/modules/hotel/components/FinanceiroHotel";
import { useAcesso } from "@/lib/access";

export const Route = createFileRoute("/financeiro/")({
  head: () => ({ meta: [{ title: "Financeiro · Anjo Host" }] }),
  component: FinanceiroPage,
});

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesTitulo = (m: string) => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
function somarMes(m: string, n: number) {
  const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

type Dados = Awaited<ReturnType<typeof carregarMes>>;

function FinanceiroPage() {
  const acesso = useAcesso();
  // hotel / hostel nao tem proprietario nem repasse: mostra o resultado do hotel
  return acesso?.tipo === "hotel" ? <FinanceiroHotel /> : <FinanceiroTemporada />;
}

function FinanceiroTemporada() {
  const [mes, setMes] = useState(todayKey().slice(0, 7));
  const [imovel, setImovel] = useState<string>("todos");
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      setDados(await carregarMes(mes));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar o financeiro.");
    } finally {
      setCarregando(false);
    }
  }, [mes]);
  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  const calculo = useMemo(() => {
    if (!dados) return null;
    const ativos = dados.imoveis.filter((i) => i.active || dados.reservas.some((r) => r.listing_id === i.id));
    const escolhidos = imovel === "todos" ? ativos : ativos.filter((i) => i.id === imovel);
    const comissao = Object.fromEntries(dados.canais.map((c) => [c.canal, c.comissao_pct]));
    const lanc = imovel === "todos" ? dados.lancamentos : dados.lancamentos.filter((l) => l.listing_id === imovel);
    return calcular(mes, escolhidos, dados.reservas, lanc, comissao);
  }, [dados, mes, imovel]);

  const t = calculo?.total;
  const ocupacao = calculo && calculo.noitesDisponiveis ? (t!.noites / calculo.noitesDisponiveis) * 100 : 0;
  const diariaMedia = t && t.noites ? t.diarias / t.noites : 0;

  function baixarCsv() {
    if (!calculo) return;
    const cols: [keyof Linha, string][] = [
      ["nome", "Imóvel"], ["noites", "Noites"], ["estadias", "Entradas"], ["diarias", "Diárias"], ["limpezaCobrada", "Limpeza cobrada"],
      ["comissaoCanal", "Comissão dos canais"], ["taxaAdm", "Taxa de administração"], ["custoLimpeza", "Custo de limpeza"],
      ["outrasReceitasProp", "Outras receitas (proprietário)"], ["outrasReceitasGestora", "Outras receitas (gestora)"],
      ["despesasProp", "Despesas (proprietário)"], ["despesasGestora", "Despesas (gestora)"], ["repasse", "Repasse ao proprietário"], ["resultadoGestora", "Resultado da gestora"],
    ];
    const fmt = (v: unknown) => (typeof v === "number" ? String(v).replace(".", ",") : `"${String(v ?? "").replace(/"/g, '""')}"`);
    const linhas = [cols.map((c) => c[1]).join(";"), ...[...calculo.linhas, calculo.total].map((l) => cols.map(([k]) => fmt(l[k])).join(";"))];
    const blob = new Blob(["\ufeff" + linhas.join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `financeiro-${mes}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Financeiro</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{mesTitulo(mes).charAt(0).toUpperCase() + mesTitulo(mes).slice(1)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Receitas das reservas entram sozinhas. Despesas e outras receitas você lança na aba Lançamentos.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-border bg-card">
            <Button variant="ghost" size="icon" onClick={() => setMes(somarMes(mes, -1))} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
            <button className="px-2 text-sm font-medium" onClick={() => setMes(todayKey().slice(0, 7))}>Este mês</button>
            <Button variant="ghost" size="icon" onClick={() => setMes(somarMes(mes, 1))} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <select value={imovel} onChange={(e) => setImovel(e.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-sm">
            <option value="todos">Todos os imóveis</option>
            {dados?.imoveis.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <Button variant="outline" onClick={baixarCsv} disabled={!calculo} className="gap-2"><Download className="h-4 w-4" /> CSV</Button>
        </div>
      </div>

      {!dados || !calculo || !t ? (
        <div className="flex justify-center py-20 text-muted-foreground">{carregando ? <Loader2 className="h-5 w-5 animate-spin" /> : "Sem dados."}</div>
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Kpi titulo="Receita bruta" valor={brl(t.receitaBruta)} nota={`${t.estadias} entrada(s) · ${t.noites} noite(s)`} />
            <Kpi titulo="Repasse aos proprietários" valor={brl(t.repasse)} destaque nota="depois de canais, taxa e despesas" negativo={t.repasse < 0} />
            <Kpi titulo="Resultado da gestora" valor={brl(t.resultadoGestora)} destaque nota="taxa de adm + limpeza − custos" negativo={t.resultadoGestora < 0} />
            <Kpi titulo="Ocupação" valor={`${ocupacao.toFixed(0)}%`} nota={`${t.noites} de ${calculo.noitesDisponiveis} noites`} />
            <Kpi titulo="Diária média" valor={brl(diariaMedia)} nota="sem limpeza, antes dos canais" />
          </div>
          {t.semValor > 0 && (
            <p className="mb-4 rounded-xl border border-[#D3A85B]/40 bg-[#D3A85B]/10 px-4 py-2 text-sm text-[#8a6420]">
              {t.semValor} reserva(s) deste mês estão sem valor total. Abra em Reservas e informe o valor para o resultado ficar certo.
            </p>
          )}
          <Tabs defaultValue="resultado">
            <TabsList>
              <TabsTrigger value="resultado">Resultado</TabsTrigger>
              <TabsTrigger value="lancamentos">Lançamentos ({dados.lancamentos.length})</TabsTrigger>
              <TabsTrigger value="taxas">Taxas e canais</TabsTrigger>
            </TabsList>
            <TabsContent value="resultado" className="mt-4">
              <Resultado calculo={calculo} />
            </TabsContent>
            <TabsContent value="lancamentos" className="mt-4">
              <Lancamentos mes={mes} imoveis={dados.imoveis} lancamentos={dados.lancamentos} onMudou={recarregar} />
            </TabsContent>
            <TabsContent value="taxas" className="mt-4">
              <Taxas imoveis={dados.imoveis} canais={dados.canais} onMudou={recarregar} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </main>
  );
}

function Kpi({ titulo, valor, nota, destaque, negativo }: { titulo: string; valor: string; nota?: string; destaque?: boolean; negativo?: boolean }) {
  return (
    <div className={"rounded-2xl border p-4 " + (destaque ? "border-[#1E3D3A]/20 bg-[#1E3D3A] text-[#F4EFE7]" : "border-border bg-card")}>
      <p className={"text-xs font-medium " + (destaque ? "text-[#F4EFE7]/70" : "text-muted-foreground")}>{titulo}</p>
      <p className={"mt-1 font-display text-2xl font-semibold " + (negativo ? (destaque ? "text-[#F3A3A3]" : "text-destructive") : destaque ? "text-[#D3A85B]" : "")}>{valor}</p>
      {nota && <p className={"mt-0.5 text-[11px] " + (destaque ? "text-[#F4EFE7]/60" : "text-muted-foreground")}>{nota}</p>}
    </div>
  );
}
