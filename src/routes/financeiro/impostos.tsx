import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Info, Loader2, Printer, RotateCcw, TriangleAlert, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { brl, todayKey } from "@/modules/reservas/lib/dates";
import { carregarPeriodo } from "@/modules/financeiro/lib/data";
import { alertasReforma, mediasDoPeriodo, simularGestora, simularProprietario, type Cenario, type EntradaGestora, type EntradaProprietario } from "@/modules/financeiro/lib/impostos";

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

function Campo({ rotulo, dica, valor, sufixo, onChange }: { rotulo: string; dica?: string; valor: number; sufixo?: string; onChange: (v: number) => void }) {
  const [txt, setTxt] = useState(fmt(valor));
  useEffect(() => setTxt(fmt(valor)), [valor]);
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {rotulo}
        {dica && <span title={dica}><Info className="h-3 w-3" /></span>}
      </span>
      <div className="relative mt-1">
        {!sufixo && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>}
        <Input
          inputMode="decimal"
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={() => {
            const n = Number(txt.replace(/\./g, "").replace(",", "."));
            if (!Number.isFinite(n) || n < 0) { setTxt(fmt(valor)); return; }
            onChange(n);
            setTxt(fmt(n));
          }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={"h-9 text-right tabular-nums " + (sufixo ? "pr-7" : "pl-8")}
        />
        {sufixo && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{sufixo}</span>}
      </div>
    </label>
  );
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

function Comparacao({ cenarios, receita, rotuloLiquido }: { cenarios: Cenario[]; receita: number; rotuloLiquido: string }) {
  const melhor = cenarios.length > 1 && receita > 0 ? cenarios.reduce((a, b) => (b.liquido > a.liquido ? b : a)) : null;
  const outro = melhor ? cenarios.find((c) => c !== melhor) : null;
  return (
    <div className="space-y-3">
      {melhor && outro && melhor.liquido !== outro.liquido && (
        <div className="flex items-center gap-2 rounded-xl border border-[#2F8F5B]/30 bg-[#2F8F5B]/10 px-4 py-2.5 text-sm text-[#1f6b42]">
          <Trophy className="h-4 w-4 shrink-0" />
          <span><b>{melhor.titulo}</b> deixa {brl(melhor.liquido - outro.liquido)} a mais por mês ({brl((melhor.liquido - outro.liquido) * 12)} por ano).</span>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {cenarios.map((c) => (
          <section key={c.id} className={"rounded-2xl border bg-card p-5 " + (c === melhor ? "border-[#1E3D3A] ring-1 ring-[#1E3D3A]/30" : "border-border")}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-semibold">{c.titulo}</h3>
              {c === melhor && <span className="rounded-full bg-[#1E3D3A] px-2 py-0.5 text-[11px] font-medium text-[#F4EFE7]">Menor custo</span>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Imposto por mês</p>
                <p className="font-display text-2xl font-semibold tabular-nums">{brl(c.imposto)}</p>
                <p className="text-[11px] text-muted-foreground">{brl(c.anual)} por ano · {pct(c.aliquotaEfetiva)} da receita</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{rotuloLiquido}</p>
                <p className={"font-display text-2xl font-semibold tabular-nums " + (c.liquido < 0 ? "text-destructive" : "text-[#1E3D3A]")}>{brl(c.liquido)}</p>
                <p className="text-[11px] text-muted-foreground">{brl(c.liquido * 12)} por ano</p>
              </div>
            </div>
            <table className="mt-4 w-full text-sm">
              <tbody>
                {c.tributos.map((t) => (
                  <tr key={t.nome} className="border-t border-border/60">
                    <td className="py-1.5 text-muted-foreground">{t.nome}</td>
                    <td className="py-1.5 text-right tabular-nums">{brl(t.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {c.avisos.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {c.avisos.map((a) => <li key={a} className="flex gap-1.5"><Info className="mt-0.5 h-3 w-3 shrink-0" />{a}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function Notas({ itens }: { itens: string[] }) {
  return (
    <section className="rounded-2xl border border-[#D3A85B]/40 bg-[#D3A85B]/10 p-5">
      <h3 className="mb-2 flex items-center gap-1.5 font-display text-base font-semibold text-[#8a6420]"><TriangleAlert className="h-4 w-4" /> Reforma tributária e taxas</h3>
      <ul className="space-y-1.5 text-sm text-[#6b4e19]">
        {itens.map((t) => <li key={t}>• {t}</li>)}
      </ul>
    </section>
  );
}
