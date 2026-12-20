import { brl } from "@/modules/reservas/lib/dates";
import type { Linha } from "../lib/calc";

type Calc = { linhas: Linha[]; total: Linha };

export function Resultado({ calculo }: { calculo: Calc }) {
  const t = calculo.total;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <Demonstrativo
          titulo="Demonstrativo do proprietário"
          linhas={[
            ["Diárias do mês", t.diarias],
            ["Comissão dos canais sobre as diárias", -t.comissaoDiarias],
            ["Outras receitas do proprietário", t.outrasReceitasProp],
            ["Taxa de administração", -t.taxaAdm],
            ["Despesas do imóvel", -t.despesasProp],
          ]}
          total={["Repasse ao proprietário", t.repasse]}
        />
        <Demonstrativo
          titulo="Resultado da gestora"
          linhas={[
            ["Taxa de administração", t.taxaAdm],
            ["Taxa de limpeza cobrada dos hóspedes", t.limpezaCobrada],
            ["Comissão dos canais sobre a limpeza", -t.comissaoLimpeza],
            ["Custo das limpezas", -t.custoLimpeza],
            ["Outras receitas da gestora", t.outrasReceitasGestora],
            ["Despesas da gestora", -t.despesasGestora],
          ]}
          total={["Resultado da gestora", t.resultadoGestora]}
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {["Imóvel", "Noites", "Diárias", "Limpeza", "Canais", "Taxa adm", "Desp. imóvel", "Repasse", "Gestora"].map((h, i) => (
                <th key={h} className={"px-4 py-3 " + (i ? "text-right" : "")}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {calculo.linhas.map((l) => (
              <tr key={l.imovelId ?? "geral"} className="border-b border-border/60">
                <td className="px-4 py-2.5 font-medium">{l.nome}</td>
                <Num v={l.noites} inteiro />
                <Num v={l.diarias} />
                <Num v={l.limpezaCobrada} />
                <Num v={-l.comissaoCanal} />
                <Num v={-l.taxaAdm} />
                <Num v={-l.despesasProp} />
                <Num v={l.repasse} forte />
                <Num v={l.resultadoGestora} forte />
              </tr>
            ))}
            <tr className="bg-secondary/60 font-semibold">
              <td className="px-4 py-3">Total</td>
              <Num v={t.noites} inteiro />
              <Num v={t.diarias} />
              <Num v={t.limpezaCobrada} />
              <Num v={-t.comissaoCanal} />
              <Num v={-t.taxaAdm} />
              <Num v={-t.despesasProp} />
              <Num v={t.repasse} forte />
              <Num v={t.resultadoGestora} forte />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Diárias rateadas pelas noites de cada mês. Taxa e custo de limpeza contam no mês da entrada do hóspede. A taxa de administração incide sobre as diárias
        depois da comissão dos canais (e sobre outras receitas do proprietário). Percentuais e valores de limpeza ficam em “Taxas e canais”.
      </p>
    </div>
  );
}

function Demonstrativo({ titulo, linhas, total }: { titulo: string; linhas: [string, number][]; total: [string, number] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="mb-3 font-display text-lg font-semibold">{titulo}</h3>
      <dl className="space-y-2 text-sm">
        {linhas.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={"tabular-nums " + (v < 0 ? "text-destructive" : "")}>{v === 0 ? "—" : brl(v, 2)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
        <span className="font-semibold">{total[0]}</span>
        <span className={"font-display text-xl font-semibold tabular-nums " + (total[1] < 0 ? "text-destructive" : "text-primary")}>{brl(total[1], 2)}</span>
      </div>
    </div>
  );
}

function Num({ v, inteiro, forte }: { v: number; inteiro?: boolean; forte?: boolean }) {
  return (
    <td className={"px-4 py-2.5 text-right tabular-nums " + (forte ? "font-semibold " : "") + (v < 0 ? "text-destructive" : "")}>
      {v === 0 ? "—" : inteiro ? v : brl(v)}
    </td>
  );
}
