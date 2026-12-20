import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BedDouble, Info, Loader2, MessageSquare, Repeat2, Wallet } from "lucide-react";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { channelInfo } from "@/modules/reservas/lib/db";
import { addDays, brl, todayKey } from "@/modules/reservas/lib/dates";
import { alertas, filaDeMensagens, type Imovel, type Reserva, type Tarefa } from "@/modules/reservas/lib/hospedagem";
import { contar, dataBR, envios, imoveis, modelos, reservasEntre, tarefasAtrasadas, tarefasEntre } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/hoje")({
  head: () => ({ meta: [{ title: "Hoje · Reservas · Anjo Host" }] }),
  component: HojePage,
});

type Periodo = "hoje" | "amanha" | "semana";

function HojePage() {
  const hoje = todayKey();
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [dados, setDados] = useState<{
    reservas: Reserva[];
    imoveis: Imovel[];
    tarefas: Tarefa[];
    atrasadas: Tarefa[];
    mensagensHoje: number;
    pedidos: number;
    semResposta: number;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [rs, ims, ts, at, ms] = await Promise.all([
          reservasEntre(addDays(hoje, -14), addDays(hoje, 15)),
          imoveis(),
          tarefasEntre(hoje, addDays(hoje, 7)),
          tarefasAtrasadas(hoje),
          modelos(),
        ]);
        const [ev, pedidos, semResposta] = await Promise.all([
          envios(rs.map((r) => r.id)),
          contar("hosp_pedidos", (q) => q.eq("status", "novo")),
          contar("avaliacoes", (q) => q.is("resposta", null)),
        ]);
        const fila = filaDeMensagens(ms, rs, ev, hoje, 0).filter((f) => f.situacao === "hoje" || f.situacao === "atrasada");
        setDados({ reservas: rs, imoveis: ims, tarefas: ts, atrasadas: at, mensagensHoje: fila.length, pedidos, semResposta });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Não foi possível carregar o painel.");
      }
    })();
  }, [hoje]);

  const ate = periodo === "hoje" ? hoje : periodo === "amanha" ? addDays(hoje, 1) : addDays(hoje, 6);
  const de = periodo === "amanha" ? addDays(hoje, 1) : hoje;
  const nome = useMemo(() => new Map((dados?.imoveis ?? []).map((i) => [i.id, i.short_name || i.name])), [dados]);
  const im = useMemo(() => new Map((dados?.imoveis ?? []).map((i) => [i.id, i])), [dados]);

  if (!dados) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  const confirmadas = dados.reservas.filter((r) => r.status === "confirmada");
  const entradas = confirmadas.filter((r) => r.check_in >= de && r.check_in <= ate);
  const saidas = confirmadas.filter((r) => r.check_out >= de && r.check_out <= ate);
  const trocas = saidas.filter((s) => confirmadas.some((e) => e.listing_id === s.listing_id && e.check_in === s.check_out));
  const hospedados = confirmadas.filter((r) => r.check_in <= hoje && r.check_out > hoje);
  const hospedesAgora = hospedados.reduce((s, r) => s + (r.guests ?? 0), 0);
  const pendentes = confirmadas.filter((r) => (r.channel === "direto" || r.channel === "outro") && Number(r.total ?? 0) > Number(r.valor_pago) && r.check_in <= ate && r.check_out >= hoje);
  const lista = alertas({ hoje, reservas: dados.reservas, imoveis: dados.imoveis, tarefas: [...dados.atrasadas, ...dados.tarefas], pedidosNovos: dados.pedidos, avaliacoesSemResposta: dados.semResposta });
  const ativos = dados.imoveis.filter((i) => i.active).length || 1;

  // tendencia: proximos 14 dias
  const dias = Array.from({ length: 14 }, (_, i) => addDays(hoje, i));
  const tendencia = dias.map((d) => ({
    d,
    ent: confirmadas.filter((r) => r.check_in === d).length,
    sai: confirmadas.filter((r) => r.check_out === d).length,
    ocup: confirmadas.filter((r) => r.check_in <= d && r.check_out > d).length / ativos,
  }));
  const maxMov = Math.max(1, ...tendencia.map((t) => Math.max(t.ent, t.sai)));

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Visão do dia"
        descricao="Quem chega, quem sai, o que precisa de atenção e as mensagens do dia."
        acoes={
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1 text-sm">
            {([["hoje", "Hoje"], ["amanha", "Amanhã"], ["semana", "7 dias"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setPeriodo(k)} className={"rounded-lg px-3 py-1.5 font-medium " + (periodo === k ? "bg-card shadow-sm" : "text-muted-foreground")}>{l}</button>
            ))}
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi icon={ArrowDownRight} titulo="Entradas" valor={entradas.length} nota={entradas.filter((r) => r.hora_entrada && r.hora_entrada < (im.get(r.listing_id)?.hora_entrada_padrao ?? "15:00")).length ? "com check-in antecipado" : "no período"} />
        <Kpi icon={ArrowUpRight} titulo="Saídas" valor={saidas.length} nota={`${saidas.filter((r) => r.hora_saida && r.hora_saida > (im.get(r.listing_id)?.hora_saida_padrao ?? "11:00")).length} com check-out tardio`} />
        <Kpi icon={Repeat2} titulo="Trocas no mesmo dia" valor={trocas.length} nota="limpeza com prazo apertado" destaque={trocas.length > 0} />
        <Kpi icon={BedDouble} titulo="Hospedados agora" valor={hospedados.length} nota={`${hospedesAgora} hóspede(s)`} />
        <Kpi icon={Wallet} titulo="Pagamentos pendentes" valor={pendentes.length} nota={brl(pendentes.reduce((s, r) => s + Number(r.total ?? 0) - Number(r.valor_pago), 0))} destaque={pendentes.length > 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Cartao titulo={`Entradas (${entradas.length})`}>
            {!entradas.length ? <Vazio>Nenhuma entrada no período.</Vazio> : (
              <ul className="divide-y divide-border">
                {entradas.map((r) => <LinhaReserva key={r.id} r={r} imovel={nome.get(r.listing_id) ?? ""} hora={r.hora_entrada || im.get(r.listing_id)?.hora_entrada_padrao || ""} data={r.check_in} hoje={hoje} />)}
              </ul>
            )}
          </Cartao>
          <Cartao titulo={`Saídas (${saidas.length})`}>
            {!saidas.length ? <Vazio>Nenhuma saída no período.</Vazio> : (
              <ul className="divide-y divide-border">
                {saidas.map((r) => {
                  const t = dados.tarefas.find((x) => x.booking_id === r.id && x.tipo === "limpeza");
                  return <LinhaReserva key={r.id} r={r} imovel={nome.get(r.listing_id) ?? ""} hora={r.hora_saida || im.get(r.listing_id)?.hora_saida_padrao || ""} data={r.check_out} hoje={hoje}
                    extra={t ? <span className={"rounded-full px-2 py-0.5 text-[11px] " + (t.status === "concluida" ? "bg-[#2F8F5B]/12 text-[#2F8F5B]" : "bg-secondary text-muted-foreground")}>limpeza {t.status === "concluida" ? "feita" : t.terminar_ate ? `até ${t.terminar_ate}` : "pendente"}</span> : null} />;
                })}
              </ul>
            )}
          </Cartao>
          <Cartao titulo="Próximos 14 dias">
            <div className="px-5 pb-4 pt-5">
              <div className="flex h-36 items-end gap-1.5">
                {tendencia.map((t) => (
                  <div key={t.d} className="flex flex-1 flex-col items-center gap-1" title={`${dataBR(t.d)} · ${t.ent} entrada(s), ${t.sai} saída(s), ocupação ${Math.round(t.ocup * 100)}%`}>
                    <div className="relative flex h-28 w-full items-end justify-center gap-0.5">
                      <div className="absolute inset-x-0 bottom-0 rounded-md bg-[#D3A85B]/15" style={{ height: `${Math.min(100, t.ocup * 100)}%` }} />
                      <div className="relative w-1/3 rounded-t bg-[#1E3D3A]" style={{ height: `${(t.ent / maxMov) * 100}%` }} />
                      <div className="relative w-1/3 rounded-t bg-[#B8893B]" style={{ height: `${(t.sai / maxMov) * 100}%` }} />
                    </div>
                    <span className={"text-[10px] " + (t.d === hoje ? "font-semibold text-foreground" : "text-muted-foreground")}>{t.d.slice(8, 10)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#1E3D3A]" /> Entradas</span>
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#B8893B]" /> Saídas</span>
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[#D3A85B]/30" /> Ocupação</span>
              </div>
            </div>
          </Cartao>
        </div>

        <div className="space-y-6">
          <Link to="/reservas/mensagens" className="flex items-center gap-3 rounded-2xl border border-border bg-primary p-5 text-primary-foreground transition hover:opacity-95">
            <MessageSquare className="h-6 w-6 text-[#D3A85B]" />
            <div>
              <p className="font-display text-2xl font-semibold">{dados.mensagensHoje}</p>
              <p className="text-sm text-primary-foreground/75">mensagem(ns) para enviar hoje</p>
            </div>
          </Link>
          <Cartao titulo={`Atenção (${lista.length})`}>
            {!lista.length ? <Vazio>Nada pendente. Tudo em dia.</Vazio> : (
              <ul className="divide-y divide-border">
                {lista.map((a, i) => (
                  <li key={i}>
                    <Link to={(a.link ?? "/reservas/hoje") as "/reservas/hoje"} className="flex gap-3 px-5 py-3 transition hover:bg-secondary/50">
                      {a.nivel === "info" ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> : <AlertTriangle className={"mt-0.5 h-4 w-4 shrink-0 " + (a.nivel === "alto" ? "text-destructive" : "text-[#B8893B]")} />}
                      <div>
                        <p className="text-sm font-medium">{a.titulo}</p>
                        <p className="text-xs text-muted-foreground">{a.detalhe}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>
    </main>
  );
}

function Kpi({ icon: Icon, titulo, valor, nota, destaque }: { icon: typeof Info; titulo: string; valor: number | string; nota: string; destaque?: boolean }) {
  return (
    <div className={"rounded-2xl border p-4 " + (destaque ? "border-[#D3A85B]/50 bg-[#D3A85B]/10" : "border-border bg-card")}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-1 font-display text-3xl font-semibold">{valor}</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{nota}</p>
    </div>
  );
}

function LinhaReserva({ r, imovel, hora, data, hoje, extra }: { r: Reserva; imovel: string; hora: string; data: string; hoje: string; extra?: React.ReactNode }) {
  const c = channelInfo(r.channel);
  const falta = (r.channel === "direto" || r.channel === "outro") && Number(r.total ?? 0) > Number(r.valor_pago);
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <div className="w-16 shrink-0 text-center">
        <p className="text-sm font-semibold tabular-nums">{hora || "—"}</p>
        <p className="text-[11px] text-muted-foreground">{data === hoje ? "hoje" : dataBR(data).slice(0, 5)}</p>
      </div>
      <div className="min-w-[160px] flex-1">
        <p className="font-medium">{r.guest_name}</p>
        <p className="text-xs text-muted-foreground">{imovel} · {r.guests ?? "?"} hóspede(s) · {dataBR(r.check_in).slice(0, 5)} → {dataBR(r.check_out).slice(0, 5)}</p>
      </div>
      <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + c.className}>{c.label}</span>
      {falta && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">pagamento pendente</span>}
      {extra}
    </li>
  );
}
