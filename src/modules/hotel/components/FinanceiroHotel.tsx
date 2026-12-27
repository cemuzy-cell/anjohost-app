// Resultado financeiro do hotel / hostel: receita por noite (competencia), consumo, ocupacao,
// diaria media (ADR), RevPAR, canais, tipo de unidade, recebido x a receber.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDays, brl, todayKey } from "@/modules/reservas/lib/dates";
import { carregarConsumos, carregarEstrutura, carregarHospedagens } from "@/modules/hotel/lib/db";
import { CATEGORIAS, resumoFinanceiro, type Categoria, type Consumo, type Hospedagem } from "@/modules/hotel/lib/hotel";
import { CANAIS, Numero, Pagina, Painel, Vazio } from "./base";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const somarMes = (m: string, n: number) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const ultimoDia = (m: string) => addDays(somarMes(m, 1) + "-01", -1);
const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;

export function FinanceiroHotel() {
  const [mes, setMes] = useState(todayKey().slice(0, 7));
  const [est, setEst] = useState<Estrutura | null>(null);
  const [hs, setHs] = useState<Hospedagem[]>([]);
  const [cs, setCs] = useState<Consumo[]>([]);
  const de = mes + "-01";
  const ate = ultimoDia(mes);

  const carregar = useCallback(async () => {
    try {
      const [e, h] = await Promise.all([carregarEstrutura(), carregarHospedagens(de, addDays(ate, 1))]);
      setEst(e); setHs(h);
      setCs(await carregarConsumos(h.map((x) => x.id)));
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível carregar o financeiro."); }
  }, [de, ate]);
  useEffect(() => void carregar(), [carregar]);

  const r = useMemo(() => (est ? resumoFinanceiro(est.quartos, est.leitos, hs, cs, de, ate) : null), [est, hs, cs, de, ate]);
  const maxDia = Math.max(1, ...(r?.porDia.map((d) => d.receita) ?? [1]));

  function exportar() {
    if (!r || !est) return;
    const nomeQ = (id: string) => est.quartos.find((q) => q.id === id)?.nome ?? "";
    const nomeL = (id: string | null) => (id ? est.leitos.find((l) => l.id === id)?.nome ?? "" : "");
    const linhas = [["Hóspede", "Quarto", "Cama", "Canal", "Entrada", "Saída", "Status", "Diária", "Noites no mês", "Diárias no mês", "Consumo", "Pago", "Forma"]];
    for (const h of hs.filter((x) => x.status !== "cancelada")) {
      const n = Math.max(0, Math.min(Date.parse(h.saida), Date.parse(addDays(ate, 1))) - Math.max(Date.parse(h.entrada), Date.parse(de))) / 864e5;
      const consumo = cs.filter((c) => c.hospedagem_id === h.id).reduce((s, c) => s + c.quantidade * c.valor_unit, 0);
      linhas.push([h.hospede, nomeQ(h.quarto_id), nomeL(h.leito_id), CANAIS[h.canal] ?? h.canal, h.entrada, h.saida, h.status, h.diaria.toFixed(2), String(n), (n * h.diaria).toFixed(2), consumo.toFixed(2), h.pago ? "sim" : "não", h.forma_pagamento ?? ""]);
    }
    const csv = linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `financeiro-hotel-${mes}.csv`;
    a.click();
  }

  return (
    <Pagina
      titulo="Financeiro"
      sub={<>Resultado de {MESES[+mes.slice(5, 7) - 1]} de {mes.slice(0, 4)}. Diária conta na noite em que o hóspede dormiu; consumo, no dia do lançamento.</>}
      acoes={
        <>
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <button onClick={() => setMes(somarMes(mes, -1))} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary" aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-[8.5rem] text-center text-sm capitalize">{MESES[+mes.slice(5, 7) - 1]} {mes.slice(0, 4)}</span>
            <button onClick={() => setMes(somarMes(mes, 1))} className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary" aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <Button variant="outline" className="gap-1.5" onClick={exportar} disabled={!r}><Download className="h-4 w-4" /> Exportar CSV</Button>
        </>
      }
    >
      {!r ? <Painel><Vazio>Carregando…</Vazio></Painel> : (
        <>
          <div className="mb-8 grid grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
            <Numero rotulo="Receita total" valor={brl(r.total)} detalhe="diárias + consumo" />
            <Numero rotulo="Diárias" valor={brl(r.diarias)} detalhe={`${r.vendidas} noites vendidas`} />
            <Numero rotulo="Consumo" valor={brl(r.consumo)} />
            <Numero rotulo="Ocupação" valor={`${r.ocupacao.toLocaleString("pt-BR")}%`} detalhe={`${r.vendidas} de ${r.disponiveis} noites`} />
            <Numero rotulo="Diária média" valor={brl(r.adr)} detalhe="por unidade vendida (ADR)" />
            <Numero rotulo="RevPAR" valor={brl(r.revpar)} detalhe="receita por unidade disponível" />
          </div>

          <Painel titulo="Dia a dia" className="mb-6" acao={<span className="text-xs text-muted-foreground">altura = receita de diárias · número = ocupação</span>}>
            <div className="flex h-44 items-end gap-[3px] px-4 pb-2 pt-4">
              {r.porDia.map((d) => (
                <div key={d.dia} className="group flex h-full flex-1 flex-col items-center justify-end" title={`${d.dia.slice(8)}/${d.dia.slice(5, 7)}: ${d.ocupadas} unidades (${d.pct}%) · ${brl(d.receita)}`}>
                  <span className="mb-1 text-[9px] tabular-nums text-muted-foreground opacity-0 group-hover:opacity-100">{d.pct}%</span>
                  <div className={"w-full rounded-t-sm " + (d.dia === todayKey() ? "bg-[#B8893B]" : "bg-[#1E3D3A]/80 group-hover:bg-[#1E3D3A]")} style={{ height: `${Math.max(2, (d.receita / maxDia) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="flex gap-[3px] px-4 pb-3">
              {r.porDia.map((d) => <span key={d.dia} className="flex-1 text-center text-[9px] tabular-nums text-muted-foreground">{+d.dia.slice(8) % 5 === 1 ? +d.dia.slice(8) : ""}</span>)}
            </div>
          </Painel>

          <div className="grid gap-6 lg:grid-cols-3">
            <Painel titulo="Por canal">
              {r.porCanal.length ? (
                <ul className="divide-y divide-border text-sm">
                  {r.porCanal.map((c) => (
                    <li key={c.canal} className="px-4 py-2.5">
                      <div className="flex justify-between"><span>{CANAIS[c.canal] ?? c.canal}</span><span className="tabular-nums">{brl(c.receita)}</span></div>
                      <div className="mt-1.5 h-1 rounded bg-secondary"><div className="h-1 rounded bg-[#1E3D3A]" style={{ width: `${pct(c.receita, r.diarias)}%` }} /></div>
                      <p className="mt-1 text-xs text-muted-foreground">{c.noites} noites · {pct(c.receita, r.diarias)}% das diárias</p>
                    </li>
                  ))}
                </ul>
              ) : <Vazio>Sem noites vendidas no mês.</Vazio>}
            </Painel>

            <Painel titulo="Quartos privativos x dormitórios">
              <ul className="divide-y divide-border text-sm">
                {r.porTipo.map((t) => (
                  <li key={t.tipo} className="px-4 py-3">
                    <div className="flex justify-between"><span className="font-medium">{t.tipo === "privativo" ? "Quartos privativos" : "Camas em dormitório"}</span><span className="tabular-nums">{brl(t.receita)}</span></div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t.noites} de {t.disponiveis} noites · ocupação {pct(t.noites, t.disponiveis)}% · diária média {brl(t.noites ? t.receita / t.noites : 0)}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Consumo por categoria</p>
                {r.porCategoria.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {r.porCategoria.map((c) => <li key={c.categoria} className="flex justify-between"><span>{CATEGORIAS[c.categoria as Categoria] ?? c.categoria}</span><span className="tabular-nums">{brl(c.valor)}</span></li>)}
                  </ul>
                ) : <p className="mt-2 text-sm text-muted-foreground">Nenhum consumo lançado.</p>}
              </div>
            </Painel>

            <Painel titulo="Recebimentos">
              <div className="grid grid-cols-2 gap-4 px-4 py-4">
                <Numero rotulo="Recebido" valor={brl(r.recebido)} detalhe="contas pagas com saída no mês" />
                <Numero rotulo="A receber" valor={brl(r.aReceber)} detalhe="hospedados e saídas sem pagamento" />
              </div>
              {r.porForma.length > 0 && (
                <ul className="divide-y divide-border border-t border-border text-sm">
                  {r.porForma.map((f) => <li key={f.forma} className="flex justify-between px-4 py-2.5"><span>{f.forma}</span><span className="tabular-nums">{brl(f.valor)}</span></li>)}
                </ul>
              )}
              <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
                Quer saber quanto vai de imposto? Use o <Link to="/financeiro/impostos" className="font-medium text-primary underline">simulador de impostos</Link>.
              </p>
            </Painel>
          </div>
        </>
      )}
    </Pagina>
  );
}
