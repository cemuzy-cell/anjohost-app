import { useEffect, useMemo, useState } from "react";
import { Calculator, RotateCcw } from "lucide-react";
import { Campo, Comparacao, Notas } from "@/modules/financeiro/components/SimuladorUI";
import { alertasReforma, simularProprietario, type EntradaProprietario } from "@/modules/financeiro/lib/impostos";
import { monthSummary, monthKey, type Cost, type Reservation } from "@/modules/proprietario/lib/finance";

/** Simulador de impostos no painel do proprietário: média dos últimos 12 meses fechados do imóvel. */
export function OwnerTaxSim({ res, costs, pct, retain, imoveis }: { res: Reservation[]; costs: Cost[]; pct: number; retain: boolean; imoveis: number }) {
  const medias = useMemo(() => {
    const hoje = new Date();
    const soma = { aluguel: 0, taxaAdm: 0, condominio: 0, iptu: 0, outras: 0 };
    for (let i = 12; i >= 1; i--) {
      const m = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const s = monthSummary(m, res, costs, pct, retain);
      const mk = monthKey(m);
      const mc = costs.filter((c) => c.month.slice(0, 10) === mk);
      const cat = (n: string) => mc.filter((c) => c.category === n).reduce((a, c) => a + Number(c.amount), 0);
      const condo = cat("Condomínio"), iptu = cat("IPTU");
      soma.aluguel += s.gross; soma.taxaAdm += s.adminFee; soma.condominio += condo; soma.iptu += iptu;
      soma.outras += s.fixed + s.variable + s.exceptional - condo - iptu;
    }
    const r = (n: number) => Math.round((n / 12) * 100) / 100;
    return { aluguel: r(soma.aluguel), taxaAdm: r(soma.taxaAdm), condominio: r(soma.condominio), iptu: r(soma.iptu), outrasDespesas: r(soma.outras) };
  }, [res, costs, pct, retain]);

  const [e, setE] = useState<EntradaProprietario>({ ...medias, outrosRendimentos: 0, deducoesLegais: 0, contabilidadePJ: 500 });
  const preencher = () => setE((p) => ({ ...p, ...medias }));
  useEffect(preencher, [medias]); // eslint-disable-line react-hooks/exhaustive-deps
  const cenarios = useMemo(() => simularProprietario(e), [e]);

  return (
    <section className="mt-8 rounded-xl border bg-card p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold"><Calculator className="h-4 w-4" /> Simulador de impostos</h3>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Quanto o seu aluguel por temporada paga de imposto como pessoa física e como empresa, com as regras de 2026 e os avisos da reforma tributária. Os campos vêm com a média dos últimos 12 meses deste imóvel; ajuste à vontade.</p>
        </div>
        <button type="button" onClick={preencher} className="flex items-center gap-1 text-xs text-primary hover:underline"><RotateCcw className="h-3.5 w-3.5" /> Média 12 meses</button>
      </div>
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <div className="space-y-3">
          <Campo rotulo="Aluguel recebido" dica="Diárias já sem a comissão dos canais." valor={e.aluguel} onChange={(v) => setE({ ...e, aluguel: v })} />
          <Campo rotulo="Taxa de administração" dica="Dedutível na pessoa física." valor={e.taxaAdm} onChange={(v) => setE({ ...e, taxaAdm: v })} />
          <Campo rotulo="Condomínio" dica="Dedutível na pessoa física." valor={e.condominio} onChange={(v) => setE({ ...e, condominio: v })} />
          <Campo rotulo="IPTU (por mês)" dica="Dedutível na pessoa física." valor={e.iptu} onChange={(v) => setE({ ...e, iptu: v })} />
          <Campo rotulo="Outras despesas" dica="Energia, internet, manutenção etc. Não reduzem o IR da pessoa física." valor={e.outrasDespesas} onChange={(v) => setE({ ...e, outrasDespesas: v })} />
          <Campo rotulo="Sua outra renda tributável" dica="Salário, pró-labore, aposentadoria. Muda a faixa do IR." valor={e.outrosRendimentos} onChange={(v) => setE({ ...e, outrosRendimentos: v })} />
          <Campo rotulo="Deduções legais" dica="Previdência, dependentes, pensão." valor={e.deducoesLegais} onChange={(v) => setE({ ...e, deducoesLegais: v })} />
          <Campo rotulo="Contabilidade da empresa" dica="Custo mensal estimado para manter uma PJ." valor={e.contabilidadePJ} onChange={(v) => setE({ ...e, contabilidadePJ: v })} />
        </div>
        <div className="space-y-5">
          <Comparacao cenarios={cenarios} receita={e.aluguel} rotuloLiquido="Fica com você" />
          <Notas itens={alertasReforma("proprietario", e.aluguel, imoveis)} />
          <p className="text-xs text-muted-foreground">Estimativa para planejamento. Não substitui a orientação de um contador.</p>
        </div>
      </div>
    </section>
  );
}
