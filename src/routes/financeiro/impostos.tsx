import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Printer, RotateCcw } from "lucide-react";
import { Campo, Comparacao, Notas } from "@/modules/financeiro/components/SimuladorUI";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, todayKey } from "@/modules/reservas/lib/dates";
import { carregarPeriodo } from "@/modules/financeiro/lib/data";
import { alertasReforma, mediasDoPeriodo, simularGestora, simularProprietario, type EntradaGestora, type EntradaProprietario } from "@/modules/financeiro/lib/impostos";

export const Route = createFileRoute("/financeiro/impostos")({
  head: () => ({ meta: [{ title: "Simulador de impostos · Financeiro · Anjo Host" }] }),
  component: ImpostosPage,
});

type Dados = Awaited<ReturnType<typeof carregarPeriodo>>;

function ultimosMeses(n: number): string[] {
  const hoje = todayKey();
  const y = +hoje.slice(0, 4);
  const m = +hoje.slice(5, 7) - 1;
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - n + i, 1)).toISOString().slice(0, 7)); // meses fechados
}

const PROP0: EntradaProprietario = { aluguel: 0, taxaAdm: 0, condominio: 0, iptu: 0, outrasDespesas: 0, outrosRendimentos: 0, deducoesLegais: 0, contabilidadePJ: 500 };
const GEST0: EntradaGestora = { receita: 0, folha: 0, despesas: 0, issPct: 5 };

function ImpostosPage() {
  const meses = useMemo(() => ultimosMeses(12), []);
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [dono, setDono] = useState("todos");
  const [prop, setProp] = useState<EntradaProprietario>(PROP0);
  const [gest, setGest] = useState<EntradaGestora>(GEST0);

  useEffect(() => {
    const ate = new Date(Date.UTC(+meses[11]!.slice(0, 4), +meses[11]!.slice(5, 7), 1)).toISOString().slice(0, 10);
    carregarPeriodo(`${meses[0]}-01`, ate)
      .then(setDados)
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Não foi possível carregar os dados."))
      .finally(() => setCarregando(false));
  }, [meses]);

  const donos = useMemo(() => [...new Set((dados?.imoveis ?? []).map((i) => i.proprietario?.trim()).filter((x): x is string => !!x))].sort(), [dados]);
  const imoveisDono = useMemo(() => (dados?.imoveis ?? []).filter((i) => dono === "todos" || i.proprietario?.trim() === dono), [dados, dono]);
  const medias = useMemo(() => (dados ? mediasDoPeriodo(meses, imoveisDono, dados.reservas, dados.lancamentos, dados.comissao) : null), [dados, meses, imoveisDono]);
  const mediasGestora = useMemo(() => (dados ? mediasDoPeriodo(meses, dados.imoveis, dados.reservas, dados.lancamentos, dados.comissao) : null), [dados, meses]);

  function preencherProp() {
    if (!medias) return;
    setProp((p) => ({ ...p, aluguel: medias.aluguel, taxaAdm: medias.taxaAdm, condominio: medias.condominio, iptu: medias.iptu, outrasDespesas: medias.outrasDespesas }));
  }
  function preencherGest() {
    if (!mediasGestora) return;
    setGest((g) => ({ ...g, receita: mediasGestora.receitaGestora, despesas: mediasGestora.despesasGestora }));
  }
  useEffect(preencherProp, [medias]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(preencherGest, [mediasGestora]); // eslint-disable-line react-hooks/exhaustive-deps

  const cenariosProp = useMemo(() => simularProprietario(prop), [prop]);
  const cenariosGest = useMemo(() => simularGestora(gest), [gest]);
  const periodo = `${meses[0]!.split("-").reverse().join("/")} a ${meses[11]!.split("-").reverse().join("/")}`;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Financeiro</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Simulador de impostos</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Compara quanto o aluguel por temporada paga de imposto como pessoa física e como empresa, com as regras de 2026. Os campos já vêm com a média mensal de {periodo}; ajuste à vontade.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 print:hidden" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir</Button>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> Carregando…</div>
      ) : (
        <Tabs defaultValue="proprietario">
          <TabsList className="print:hidden">
            <TabsTrigger value="proprietario">Proprietário</TabsTrigger>
            <TabsTrigger value="gestora">Gestora</TabsTrigger>
          </TabsList>

          <TabsContent value="proprietario" className="mt-4">
            <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
              <section className="h-fit space-y-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold">Dados do mês</h3>
                  <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={preencherProp}><RotateCcw className="h-3.5 w-3.5" /> Média 12 meses</Button>
                </div>
                <label className="block text-xs font-medium text-muted-foreground">
                  Proprietário
                  <select value={dono} onChange={(e) => setDono(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground">
                    <option value="todos">Todos os imóveis ({dados?.imoveis.length ?? 0})</option>
                    {donos.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
                <Campo rotulo="Aluguel recebido" dica="Diárias já sem a comissão dos canais, mais outras receitas do proprietário." valor={prop.aluguel} onChange={(v) => setProp({ ...prop, aluguel: v })} />
                <Campo rotulo="Taxa de administração" dica="Dedutível na pessoa física." valor={prop.taxaAdm} onChange={(v) => setProp({ ...prop, taxaAdm: v })} />
                <Campo rotulo="Condomínio" dica="Dedutível na pessoa física. Vem dos lançamentos com categoria Condomínio." valor={prop.condominio} onChange={(v) => setProp({ ...prop, condominio: v })} />
                <Campo rotulo="IPTU (por mês)" dica="Dedutível na pessoa física." valor={prop.iptu} onChange={(v) => setProp({ ...prop, iptu: v })} />
                <Campo rotulo="Outras despesas" dica="Energia, internet, manutenção etc. Não reduzem o IR da pessoa física." valor={prop.outrasDespesas} onChange={(v) => setProp({ ...prop, outrasDespesas: v })} />
                <div className="border-t border-border pt-3" />
                <Campo rotulo="Outra renda tributável do proprietário" dica="Salário, pró-labore, aposentadoria. Muda a faixa do IR." valor={prop.outrosRendimentos} onChange={(v) => setProp({ ...prop, outrosRendimentos: v })} />
                <Campo rotulo="Deduções legais (previdência, dependentes)" dica="Se for menor que R$ 607,20, usamos o desconto simplificado." valor={prop.deducoesLegais} onChange={(v) => setProp({ ...prop, deducoesLegais: v })} />
                <Campo rotulo="Contabilidade da empresa" dica="Custo mensal estimado para manter uma PJ." valor={prop.contabilidadePJ} onChange={(v) => setProp({ ...prop, contabilidadePJ: v })} />
              </section>
              <div className="space-y-5">
                <Comparacao cenarios={cenariosProp} receita={prop.aluguel} rotuloLiquido="Fica com o proprietário" />
                <Notas itens={[
                  ...alertasReforma("proprietario", prop.aluguel, imoveisDono.length),
                  "Taxa de turismo do Rio (Lei 9.817/2026): R$ 10 por dia para brasileiros e R$ 20 para estrangeiros, por pessoa, até 7 dias. É paga pelo hóspede e deve aparecer separada do preço; não entra na renda do proprietário. Moradores do estado do RJ e menores de 12 anos são isentos.",
                ]} />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="gestora" className="mt-4">
            <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
              <section className="h-fit space-y-3 rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold">Dados do mês</h3>
                  <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={preencherGest}><RotateCcw className="h-3.5 w-3.5" /> Média 12 meses</Button>
                </div>
                <Campo rotulo="Receita da gestora" dica="Taxa de administração + limpeza cobrada (sem a comissão do canal) + outras receitas da gestora." valor={gest.receita} onChange={(v) => setGest({ ...gest, receita: v })} />
                <Campo rotulo="Folha + pró-labore" dica="Define o fator R do Simples: com 28% ou mais da receita, cai no Anexo III." valor={gest.folha} onChange={(v) => setGest({ ...gest, folha: v })} />
                <Campo rotulo="Custos da operação" dica="Custo das limpezas e despesas lançadas como da gestora." valor={gest.despesas} onChange={(v) => setGest({ ...gest, despesas: v })} />
                <Campo rotulo="ISS do município (Lucro Presumido)" dica="De 2% a 5%, conforme o município. Confira com seu contador." valor={gest.issPct} sufixo="%" onChange={(v) => setGest({ ...gest, issPct: v })} />
              </section>
              <div className="space-y-5">
                <Comparacao cenarios={cenariosGest} receita={gest.receita} rotuloLiquido="Resultado depois de folha e custos" />
                <Notas itens={[
                  "Administração de imóveis de terceiros é tributada no Simples pelo Anexo V ou, com fator R de 28% ou mais, pelo Anexo III.",
                  ...alertasReforma("gestora", gest.receita, 0),
                ]} />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}
      <p className="mt-6 text-xs text-muted-foreground">Estimativa para planejamento, com as regras em vigor em 2026. Não substitui a orientação de um contador.</p>
    </main>
  );
}

