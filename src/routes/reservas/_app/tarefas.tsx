import { createFileRoute } from "@tanstack/react-router";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Clock, Loader2, Play, Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import type { Imovel, Tarefa } from "@/modules/reservas/lib/hospedagem";
import { dataBR, imoveis, tarefasAtrasadas, tarefasEntre, useEquipe } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/tarefas")({
  head: () => ({ meta: [{ title: "Tarefas · Reservas · Anjo Host" }] }),
  component: TarefasPage,
});

const TIPOS: Record<string, string> = { limpeza: "Limpeza", manutencao: "Manutenção", vistoria: "Vistoria", entrega_chaves: "Entrega de chaves", outro: "Outro" };
const STATUS: Record<Tarefa["status"], [string, string]> = {
  pendente: ["Pendente", "bg-secondary text-foreground"],
  em_andamento: ["Em andamento", "bg-[#D3A85B]/20 text-[#8a6420]"],
  concluida: ["Concluída", "bg-[#2F8F5B]/12 text-[#2F8F5B]"],
  cancelada: ["Cancelada", "bg-muted text-muted-foreground"],
};

type Nova = { tipo: string; listing_id: string; titulo: string; data: string; inicio_apos: string; terminar_ate: string; responsavel: string; observacao: string };

function TarefasPage() {
  const hoje = todayKey();
  const [dias, setDias] = useState(7);
  const [tarefas, setTarefas] = useState<Tarefa[] | null>(null);
  const [lista, setLista] = useState<Imovel[]>([]);
  const [filtroTipo, setFiltroTipo] = useState("todos");
  const [filtroResp, setFiltroResp] = useState("todos");
  const [verConcluidas, setVerConcluidas] = useState(false);
  const [nova, setNova] = useState<Nova | null>(null);
  const equipe = useEquipe();

  const carregar = useCallback(async () => {
    try {
      const [at, ts, ims] = await Promise.all([tarefasAtrasadas(hoje), tarefasEntre(hoje, addDays(hoje, dias)), imoveis()]);
      setTarefas([...at, ...ts]);
      setLista(ims);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar tarefas");
    }
  }, [hoje, dias]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nome = useMemo(() => new Map(lista.map((i) => [i.id, i.short_name || i.name])), [lista]);
  const pessoa = useMemo(() => new Map(equipe.map((p) => [p.id, p.nome])), [equipe]);

  async function mudar(t: Tarefa, campos: Partial<Tarefa>) {
    const { error } = await db.from("op_tarefas").update(campos).eq("id", t.id);
    if (error) return void toast.error(error.message);
    setTarefas((l) => (l ?? []).map((x) => (x.id === t.id ? { ...x, ...campos } : x)));
  }

  async function salvarNova() {
    if (!nova) return;
    if (!nova.titulo.trim() || !nova.data) return void toast.error("Informe título e data.");
    const { error } = await db.from("op_tarefas").insert({
      tipo: nova.tipo, listing_id: nova.listing_id || null, titulo: nova.titulo.trim(), data: nova.data,
      inicio_apos: nova.inicio_apos || null, terminar_ate: nova.terminar_ate || null, responsavel: nova.responsavel || null, observacao: nova.observacao || null,
    });
    if (error) return void toast.error(error.message);
    toast.success("Tarefa criada");
    setNova(null);
    void carregar();
  }

  const filtradas = (tarefas ?? []).filter(
    (t) => (verConcluidas || t.status !== "concluida") && (filtroTipo === "todos" || t.tipo === filtroTipo) && (filtroResp === "todos" || (filtroResp === "ninguem" ? !t.responsavel : t.responsavel === filtroResp)),
  );
  const grupos = new Map<string, Tarefa[]>();
  for (const t of filtradas) {
    const k = t.data < hoje ? "atrasadas" : t.data;
    grupos.set(k, [...(grupos.get(k) ?? []), t]);
  }
  const rotulo = (k: string) => (k === "atrasadas" ? "Atrasadas" : k === hoje ? "Hoje" : k === addDays(hoje, 1) ? "Amanhã" : dataBR(k));

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Tarefas"
        descricao={<>Cada reserva confirmada gera sozinha a limpeza da saída, com a janela entre a saída e a próxima entrada. <Zap className="inline h-3.5 w-3.5 text-[#B8893B]" /> marca as automáticas.</>}
        acoes={<Button className="gap-2" onClick={() => setNova({ tipo: "manutencao", listing_id: lista[0]?.id ?? "", titulo: "", data: hoje, inicio_apos: "", terminar_ate: "", responsavel: "", observacao: "" })}><Plus className="h-4 w-4" /> Nova tarefa</Button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select value={dias} onChange={(e) => setDias(Number(e.target.value))} className="h-9 rounded-lg border border-border bg-card px-3 text-sm">
          <option value={1}>Hoje e amanhã</option><option value={7}>Próximos 7 dias</option><option value={30}>Próximos 30 dias</option>
        </select>
        <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="h-9 rounded-lg border border-border bg-card px-3 text-sm">
          <option value="todos">Todos os tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filtroResp} onChange={(e) => setFiltroResp(e.target.value)} className="h-9 rounded-lg border border-border bg-card px-3 text-sm">
          <option value="todos">Todos os responsáveis</option><option value="ninguem">Sem responsável</option>
          {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <label className="ml-1 flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={verConcluidas} onChange={(e) => setVerConcluidas(e.target.checked)} /> mostrar concluídas</label>
      </div>

      {!tarefas ? (
        <div className="flex justify-center py-20 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : !filtradas.length ? (
        <Cartao><Vazio>Nenhuma tarefa no período. As limpezas aparecem aqui assim que houver reservas.</Vazio></Cartao>
      ) : (
        <div className="space-y-5">
          {[...grupos.entries()].map(([k, ts]) => (
            <Cartao key={k} titulo={<span className={k === "atrasadas" ? "text-destructive" : ""}>{rotulo(k)} <span className="text-sm font-normal text-muted-foreground">· {ts.length}</span></span>}>
              <ul className="divide-y divide-border">
                {ts.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-[220px] flex-1">
                      <p className="font-medium">{t.automatica && <Zap className="mr-1 inline h-3.5 w-3.5 text-[#B8893B]" />}{t.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        {TIPOS[t.tipo] ?? t.tipo} · {t.listing_id ? nome.get(t.listing_id) : "Geral"}
                        {k === "atrasadas" && ` · era para ${dataBR(t.data)}`}
                        {t.inicio_apos && <> · <Clock className="inline h-3 w-3" /> após {t.inicio_apos}</>}
                        {t.terminar_ate ? <span className="font-medium text-[#B8893B]"> · terminar até {t.terminar_ate} (hóspede chega)</span> : t.proxima_entrada ? ` · próxima entrada ${dataBR(t.proxima_entrada)}` : t.tipo === "limpeza" ? " · sem próxima reserva" : ""}
                      </p>
                      {t.observacao && <p className="mt-0.5 text-xs italic text-muted-foreground">{t.observacao}</p>}
                    </div>
                    <SelectSalvar valor={t.responsavel ?? ""} onSalvar={(v) => mudar(t, { responsavel: v || null })} className={"h-8 max-w-[170px] rounded-lg border px-2 text-xs " + (t.responsavel ? "border-border bg-card" : "border-[#D3A85B]/60 bg-[#D3A85B]/10")}>
                      <option value="">Sem responsável</option>
                      {equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </SelectSalvar>
                    <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + STATUS[t.status][1]}>{STATUS[t.status][0]}</span>
                    <div className="flex gap-1">
                      {t.status === "pendente" && <Button size="sm" variant="outline" className="gap-1" onClick={() => void mudar(t, { status: "em_andamento" })}><Play className="h-3.5 w-3.5" /> Iniciar</Button>}
                      {t.status !== "concluida" && <Button size="sm" className="gap-1" onClick={() => void mudar(t, { status: "concluida" })}><Check className="h-3.5 w-3.5" /> Concluir</Button>}
                      {t.status === "concluida" && <Button size="sm" variant="ghost" onClick={() => void mudar(t, { status: "pendente" })}>Reabrir</Button>}
                      {!t.automatica && <Button size="icon" variant="ghost" title="Apagar" onClick={async () => { const { error } = await db.from("op_tarefas").delete().eq("id", t.id); if (error) toast.error(error.message); else void carregar(); }}><Trash2 className="h-4 w-4" /></Button>}
                    </div>
                    {t.responsavel && <span className="w-full text-right text-[11px] text-muted-foreground sm:hidden">{pessoa.get(t.responsavel)}</span>}
                  </li>
                ))}
              </ul>
            </Cartao>
          ))}
        </div>
      )}

      <Dialog open={!!nova} onOpenChange={(o) => !o && setNova(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Nova tarefa</DialogTitle></DialogHeader>
          {nova && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Tipo"><select value={nova.tipo} onChange={(e) => setNova({ ...nova, tipo: e.target.value })} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
                <Campo label="Imóvel"><select value={nova.listing_id} onChange={(e) => setNova({ ...nova, listing_id: e.target.value })} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">Geral</option>{lista.map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}</select></Campo>
              </div>
              <Campo label="Título"><Input value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} placeholder="ex.: trocar resistência do chuveiro" autoFocus /></Campo>
              <div className="grid grid-cols-3 gap-3">
                <Campo label="Data"><Input type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></Campo>
                <Campo label="Após"><Input type="time" value={nova.inicio_apos} onChange={(e) => setNova({ ...nova, inicio_apos: e.target.value })} /></Campo>
                <Campo label="Até"><Input type="time" value={nova.terminar_ate} onChange={(e) => setNova({ ...nova, terminar_ate: e.target.value })} /></Campo>
              </div>
              <Campo label="Responsável"><select value={nova.responsavel} onChange={(e) => setNova({ ...nova, responsavel: e.target.value })} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="">Sem responsável</option>{equipe.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Campo>
              <Campo label="Observação"><Input value={nova.observacao} onChange={(e) => setNova({ ...nova, observacao: e.target.value })} /></Campo>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setNova(null)}>Cancelar</Button><Button onClick={() => void salvarNova()}>Criar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}

