import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { LogIn, LogOut, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDays, range, todayKey, weekday, WEEKDAYS_SHORT } from "@/modules/reservas/lib/dates";
import { carregarEstrutura, carregarHospedagens, importarReservasCanais, mudarStatus } from "@/modules/hotel/lib/db";
import { chegadas, ocupacao, ocupandoNoite, saidas, unidades, type Hospedagem } from "@/modules/hotel/lib/hotel";
import { CANAIS, dataCurta, dataLonga, Numero, Pagina, Painel, SeletorDia, Vazio } from "@/modules/hotel/components/base";
import { HospedagemDialog, type Rascunho } from "@/modules/hotel/components/HospedagemDialog";

export const Route = createFileRoute("/hotel/")({
  head: () => ({ meta: [{ title: "Mapa e recepção · Hotel · Anjo Host" }] }),
  component: MapaPage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;
const DIAS = 14;
let importouNaSessao = false; // importa as reservas dos canais uma vez por sessao, ao abrir o mapa

function MapaPage() {
  const [dia, setDia] = useState(todayKey());
  const [inicio, setInicio] = useState(addDays(todayKey(), -1));
  const [est, setEst] = useState<Estrutura | null>(null);
  const [hs, setHs] = useState<Hospedagem[]>([]);
  const [rasc, setRasc] = useState<Rascunho | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const de = inicio < dia ? inicio : dia;
      const ate = addDays(inicio, DIAS) > addDays(dia, 1) ? addDays(inicio, DIAS) : addDays(dia, 1);
      const [e, h] = await Promise.all([carregarEstrutura(), carregarHospedagens(addDays(de, -30), addDays(ate, 30))]);
      setEst(e);
      setHs(h);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar o hotel.");
    }
  }, [inicio, dia]);
  useEffect(() => void recarregar(), [recarregar]);
  useEffect(() => {
    if (importouNaSessao) return;
    importouNaSessao = true;
    importarReservasCanais(todayKey())
      .then((r) => {
        if (r.criadas + r.atualizadas > 0) { toast.success(`${r.criadas + r.atualizadas} reserva(s) dos canais atualizada(s) no mapa.`); void recarregar(); }
        if (r.conflitos.length) toast.warning(`${r.conflitos.length} reserva(s) dos canais não couberam. Veja em Canais.`);
      })
      .catch(() => { /* sem canais ligados ou sem permissao: o mapa segue normal */ });
  }, [recarregar]);

  const dias = useMemo(() => range(inicio, DIAS), [inicio]);
  const us = useMemo(() => (est ? unidades(est.quartos, est.leitos) : []), [est]);
  const oc = useMemo(() => (est ? ocupacao(est.quartos, est.leitos, hs, dia) : null), [est, hs, dia]);
  const cheg = chegadas(hs, dia);
  const sai = saidas(hs, dia).filter((h) => h.status !== "finalizada");
  const casa = ocupandoNoite(hs, dia).filter((h) => h.status === "hospedado");
  const nomeUnidade = (h: Hospedagem) => {
    const q = est?.quartos.find((x) => x.id === h.quarto_id);
    const l = est?.leitos.find((x) => x.id === h.leito_id);
    return `${q?.nome ?? ""}${l ? ` · ${l.nome}` : ""}`;
  };

  async function checkin(h: Hospedagem) {
    try { await mudarStatus(h.id, "hospedado"); toast.success(`Check-in de ${h.hospede.split(" ")[0]} feito.`); void recarregar(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  if (est && !est.quartos.length) {
    return (
      <Pagina titulo="Mapa e recepção">
        <Painel><Vazio>Cadastre os quartos e as camas em <Link to="/hotel/configurar" className="font-medium text-primary underline">Quartos e ajustes</Link> para começar.</Vazio></Painel>
      </Pagina>
    );
  }

  return (
    <Pagina
      titulo="Mapa e recepção"
      sub={dataLonga(dia)}
      acoes={<><SeletorDia dia={dia} onChange={(d) => { setDia(d); setInicio(addDays(d, -1)); }} /><Button onClick={() => setRasc({ entrada: dia, saida: addDays(dia, 1), status: "reservada", canal: "balcao", pessoas: 1 })} className="gap-1.5"><Plus className="h-4 w-4" /> Nova hospedagem</Button></>}
    >
      <div className="mb-8 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        <Numero rotulo="Ocupação da noite" valor={`${oc?.pct ?? 0}%`} detalhe={`${oc?.ocupadas ?? 0} de ${oc?.total ?? 0} quartos e camas`} />
        <Numero rotulo="Hóspedes na casa" valor={oc?.hospedes ?? 0} />
        <Numero rotulo="Chegadas" valor={cheg.length} detalhe={`${cheg.filter((h) => h.status === "hospedado").length} já fizeram check-in`} />
        <Numero rotulo="Saídas" valor={sai.length} />
      </div>

      <div className="mb-8 grid gap-4 lg:grid-cols-3">
        <Painel titulo={<span className="flex items-center gap-2"><LogIn className="h-4 w-4 text-[#2F8F5B]" /> Chegadas</span>}>
          {cheg.length ? (
            <ul className="divide-y divide-border">
              {cheg.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-2.5">
                  <button onClick={() => setRasc(h)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-sm font-medium">{h.hospede}</p>
                    <p className="text-xs text-muted-foreground">{nomeUnidade(h)} · {h.pessoas} {h.pessoas === 1 ? "pessoa" : "pessoas"} · {CANAIS[h.canal] ?? h.canal}</p>
                  </button>
                  {h.status === "reservada" ? <Button size="sm" variant="outline" onClick={() => void checkin(h)}>Check-in</Button> : <span className="text-xs font-medium text-[#2F8F5B]">Na casa</span>}
                </li>
              ))}
            </ul>
          ) : <Vazio>Nenhuma chegada.</Vazio>}
        </Painel>
        <Painel titulo={<span className="flex items-center gap-2"><LogOut className="h-4 w-4 text-[#B8893B]" /> Saídas</span>}>
          {sai.length ? (
            <ul className="divide-y divide-border">
              {sai.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{h.hospede}</p>
                    <p className="text-xs text-muted-foreground">{nomeUnidade(h)}</p>
                  </div>
                  <Link to="/hotel/contas" search={{ h: h.id }} className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-secondary">Fechar conta</Link>
                </li>
              ))}
            </ul>
          ) : <Vazio>Nenhuma saída.</Vazio>}
        </Painel>
        <Painel titulo="Hospedados agora">
          {casa.length ? (
            <ul className="max-h-72 divide-y divide-border overflow-y-auto">
              {casa.map((h) => (
                <li key={h.id}>
                  <button onClick={() => setRasc(h)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-secondary/50">
                    <span className="min-w-0 flex-1 truncate text-sm">{h.hospede}</span>
                    <span className="text-xs text-muted-foreground">{nomeUnidade(h)} · até {dataCurta(h.saida)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Vazio>Ninguém hospedado nesta noite.</Vazio>}
        </Painel>
      </div>

      <Painel
        titulo="Ocupação por quarto e cama"
        acao={<div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setInicio(addDays(inicio, -7))}>‹ 7 dias</Button><Button size="sm" variant="ghost" onClick={() => setInicio(addDays(inicio, 7))}>7 dias ›</Button></div>}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-44 border-b border-border bg-card px-3 py-2 text-left font-medium text-muted-foreground">Quarto / cama</th>
                {dias.map((d) => (
                  <th key={d} className={"border-b border-l border-border px-1 py-2 text-center font-medium " + (d === dia ? "bg-[#B8893B]/10 text-foreground" : "text-muted-foreground")}>
                    <div className="uppercase tracking-wide">{WEEKDAYS_SHORT[weekday(d)]}</div>
                    <div className="tabular-nums">{d.slice(8)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {us.map(({ quarto: q, leito: l }, idx) => {
                const daUnidade = hs.filter((h) => h.quarto_id === q.id && (h.leito_id ?? null) === (l?.id ?? null) && (h.status === "reservada" || h.status === "hospedado" || h.status === "finalizada"));
                const primeiraDoQuarto = idx === 0 || us[idx - 1]!.quarto.id !== q.id;
                return (
                  <tr key={q.id + (l?.id ?? "")} className={primeiraDoQuarto && idx > 0 ? "border-t-2 border-border" : ""}>
                    <td className="sticky left-0 z-10 border-b border-border bg-card px-3 py-1.5">
                      {primeiraDoQuarto && <span className="block text-[13px] font-semibold text-foreground">{q.nome}</span>}
                      <span className="text-[11px] text-muted-foreground">{l ? l.nome : `privativo · ${q.capacidade}p`}</span>
                    </td>
                    {dias.map((d) => {
                      const h = daUnidade.find((x) => x.entrada <= d && d < x.saida);
                      const inicioBarra = h && (h.entrada === d || d === dias[0]);
                      const cor = h?.status === "hospedado" ? "bg-[#1E3D3A] text-[#F4EFE7]" : h?.status === "finalizada" ? "bg-[#D8CFC2] text-[#4A4540]" : "bg-[#E8D9B8] text-[#5A4520]";
                      return (
                        <td key={d} className={"h-9 border-b border-l border-border p-0 " + (d === dia ? "bg-[#B8893B]/5" : "")}>
                          {h ? (
                            <button onClick={() => setRasc(h)} title={`${h.hospede} · ${dataCurta(h.entrada)} a ${dataCurta(h.saida)}`} className={"flex h-7 w-full items-center overflow-hidden whitespace-nowrap px-1.5 text-[11px] font-medium " + cor + (h.entrada === d ? " ml-0.5 rounded-l-md" : "") + (addDaysSafe(d) === h.saida ? " mr-0.5 rounded-r-md" : "")}>
                              {inicioBarra ? h.hospede.split(" ")[0] : ""}
                            </button>
                          ) : (
                            <button onClick={() => setRasc({ quarto_id: q.id, leito_id: l?.id ?? null, entrada: d, saida: addDays(d, 1), diaria: q.diaria, cafe_incluso: q.cafe_incluso, pessoas: l ? 1 : Math.min(2, q.capacidade), status: "reservada", canal: "balcao" })} className="h-full w-full hover:bg-secondary/60" aria-label={`Nova hospedagem em ${q.nome} ${l?.nome ?? ""} ${d}`} />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-4 border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-[#E8D9B8]" /> Reservada</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-[#1E3D3A]" /> Hospedado</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded-sm bg-[#D8CFC2]" /> Finalizada</span>
          <span>Clique num espaço vazio para criar uma hospedagem.</span>
        </div>
      </Painel>

      {rasc && est && (
        <HospedagemDialog rascunho={rasc} quartos={est.quartos} leitos={est.leitos} hospedagens={hs} onClose={() => setRasc(null)} onSaved={() => { setRasc(null); void recarregar(); }} />
      )}
    </Pagina>
  );
}

const addDaysSafe = (d: string) => addDays(d, 1);
