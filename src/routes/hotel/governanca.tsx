import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import { carregarEstrutura, carregarGovernanca, carregarHospedagens, salvarGovernanca } from "@/modules/hotel/lib/db";
import { governancaDoDia, ocupandoNoite, STATUS_GOV, TIPO_GOV, type Governanca, type Hospedagem, type StatusGov, type TipoGov } from "@/modules/hotel/lib/hotel";
import { dataLonga, Numero, Pagina, Painel, SeletorDia, Vazio } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel/governanca")({
  head: () => ({ meta: [{ title: "Governança · Hotel · Anjo Host" }] }),
  component: GovernancaPage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;
const FLUXO: StatusGov[] = ["sujo", "limpando", "limpo", "inspecionado"];
const COR: Record<StatusGov, string> = {
  sujo: "bg-[#B42318]/10 text-[#B42318]",
  limpando: "bg-[#B8893B]/15 text-[#7A5A22]",
  limpo: "bg-[#2F8F5B]/10 text-[#2F8F5B]",
  inspecionado: "bg-[#1E3D3A] text-[#F4EFE7]",
  bloqueado: "bg-[#6A6259]/15 text-[#4A4540]",
};

function GovernancaPage() {
  const [dia, setDia] = useState(todayKey());
  const [est, setEst] = useState<Estrutura | null>(null);
  const [hs, setHs] = useState<Hospedagem[]>([]);
  const [gov, setGov] = useState<Governanca[]>([]);

  const recarregar = useCallback(async () => {
    try {
      const [e, h, g] = await Promise.all([carregarEstrutura(), carregarHospedagens(addDays(dia, -60), addDays(dia, 1)), carregarGovernanca(dia)]);
      setEst(e); setHs(h); setGov(g);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar a governança.");
    }
  }, [dia]);
  useEffect(() => void recarregar(), [recarregar]);

  const tarefas = useMemo(() => (est ? governancaDoDia(est.quartos, hs, dia) : []), [est, hs, dia]);
  const linhas = useMemo(() => {
    if (!est) return [];
    const noite = ocupandoNoite(hs, dia);
    return est.quartos.filter((q) => q.ativo).map((q) => {
      const t = tarefas.find((x) => x.quarto.id === q.id);
      const g = gov.find((x) => x.quarto_id === q.id);
      const status: StatusGov = g?.status ?? (t ? "sujo" : "limpo");
      const tipo: TipoGov | null = g?.tipo ?? t?.tipo ?? null;
      const ocupada = noite.filter((h) => h.quarto_id === q.id).reduce((s, h) => s + (h.pessoas || 1), 0);
      return { q, t, g, status, tipo, ocupada };
    }).sort((a, b) => Number(!a.tipo) - Number(!b.tipo) || a.q.nome.localeCompare(b.q.nome, "pt-BR", { numeric: true }));
  }, [est, tarefas, gov, hs, dia]);

  const conta = (s: StatusGov) => linhas.filter((l) => l.tipo && l.status === s).length;

  async function mudar(quartoId: string, tipo: TipoGov, status: StatusGov, extra: Partial<Governanca> = {}) {
    const atual = gov.find((x) => x.quarto_id === quartoId);
    try {
      await salvarGovernanca({ quarto_id: quartoId, data: dia, tipo, status, responsavel: extra.responsavel ?? atual?.responsavel ?? null, observacao: extra.observacao ?? atual?.observacao ?? null });
      void recarregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  return (
    <Pagina titulo="Governança" sub={dataLonga(dia)} acoes={<SeletorDia dia={dia} onChange={setDia} />}>
      <div className="mb-8 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        <Numero rotulo="Para arrumar" valor={linhas.filter((l) => l.tipo).length} detalhe={`${tarefas.filter((t) => t.tipo === "saida").length} limpezas de saída`} />
        <Numero rotulo="Sujos" valor={conta("sujo")} />
        <Numero rotulo="Em limpeza" valor={conta("limpando")} />
        <Numero rotulo="Prontos" valor={conta("limpo") + conta("inspecionado")} />
      </div>

      <Painel titulo="Quartos do dia" acao={<span className="text-xs text-muted-foreground">Toque no status para avançar: sujo → limpando → limpo → inspecionado</span>}>
        {linhas.length ? (
          <ul className="divide-y divide-border">
            {linhas.map(({ q, status, tipo, ocupada, g }) => (
              <li key={q.id} className={"grid items-center gap-3 px-4 py-3 sm:grid-cols-[110px_1fr_150px_1.2fr]" + (tipo ? "" : " opacity-60")}>
                <div>
                  <p className="text-sm font-semibold">{q.nome}</p>
                  <p className="text-[11px] text-muted-foreground">{q.tipo === "dormitorio" ? "Dormitório" : "Privativo"}{ocupada ? ` · ${ocupada} hósp.` : " · vago"}</p>
                </div>
                <div className="text-sm">{tipo ? TIPO_GOV[tipo] : "Sem tarefa hoje"}</div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => tipo && void mudar(q.id, tipo, FLUXO[(FLUXO.indexOf(status) + 1) % FLUXO.length] ?? "sujo")}
                    disabled={!tipo}
                    className={"rounded-full px-3 py-1 text-xs font-semibold " + COR[status]}
                  >{STATUS_GOV[status]}</button>
                  {tipo && status !== "bloqueado" && <button onClick={() => void mudar(q.id, tipo, "bloqueado")} className="text-[11px] text-muted-foreground underline">bloquear</button>}
                </div>
                {tipo ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Input className="h-8 text-xs" placeholder="Responsável" defaultValue={g?.responsavel ?? ""} onBlur={(e) => e.target.value !== (g?.responsavel ?? "") && void mudar(q.id, tipo, status, { responsavel: e.target.value })} />
                    <Input className="h-8 text-xs" placeholder="Observação" defaultValue={g?.observacao ?? ""} onBlur={(e) => e.target.value !== (g?.observacao ?? "") && void mudar(q.id, tipo, status, { observacao: e.target.value })} />
                  </div>
                ) : <span />}
              </li>
            ))}
          </ul>
        ) : <Vazio>Nenhum quarto cadastrado.</Vazio>}
      </Painel>
    </Pagina>
  );
}
