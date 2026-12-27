import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDays, brl, todayKey } from "@/modules/reservas/lib/dates";
import { carregarCafe, carregarEstrutura, carregarHospedagens, desmarcarCafe, lancarConsumo, marcarCafe } from "@/modules/hotel/lib/db";
import { cafeDoDia, type CafeRegistro, type Hospedagem } from "@/modules/hotel/lib/hotel";
import { dataLonga, Numero, Pagina, Painel, SeletorDia, Vazio } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel/cafe")({
  head: () => ({ meta: [{ title: "Café da manhã · Hotel · Anjo Host" }] }),
  component: CafePage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;

function CafePage() {
  const [dia, setDia] = useState(todayKey());
  const [est, setEst] = useState<Estrutura | null>(null);
  const [hs, setHs] = useState<Hospedagem[]>([]);
  const [reg, setReg] = useState<CafeRegistro[]>([]);

  const recarregar = useCallback(async () => {
    try {
      const [e, h, r] = await Promise.all([carregarEstrutura(), carregarHospedagens(addDays(dia, -60), addDays(dia, 1)), carregarCafe(dia)]);
      setEst(e); setHs(h); setReg(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar o café.");
    }
  }, [dia]);
  useEffect(() => void recarregar(), [recarregar]);

  const cafe = useMemo(() => cafeDoDia(hs, dia), [hs, dia]);
  const servidas = reg.reduce((s, r) => s + r.pessoas, 0);
  const avulsos = reg.filter((r) => r.avulso).reduce((s, r) => s + r.pessoas, 0);
  const preco = est?.config.cafe_preco_avulso ?? 0;
  const nomeUnidade = (h: Hospedagem) => {
    const q = est?.quartos.find((x) => x.id === h.quarto_id);
    const l = est?.leitos.find((x) => x.id === h.leito_id);
    return `${q?.nome ?? ""}${l ? ` · ${l.nome}` : ""}`;
  };
  const ordenada = [...cafe.lista].sort((a, b) => nomeUnidade(a).localeCompare(nomeUnidade(b), "pt-BR", { numeric: true }));

  async function servir(h: Hospedagem) {
    try {
      const avulso = !h.cafe_incluso;
      await marcarCafe(h.id, dia, h.pessoas || 1, avulso);
      if (avulso && preco > 0) await lancarConsumo({ hospedagem_id: h.id, item_id: null, descricao: `Café da manhã avulso (${dia.split("-").reverse().join("/")})`, categoria: "cafe", quantidade: h.pessoas || 1, valor_unit: preco });
      void recarregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }
  async function desfazer(h: Hospedagem) {
    try { await desmarcarCafe(h.id, dia); void recarregar(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  return (
    <Pagina
      titulo="Café da manhã"
      sub={<>{dataLonga(dia)}{est ? ` · servido das ${est.config.cafe_inicio.slice(0, 5)} às ${est.config.cafe_fim.slice(0, 5)}` : ""}</>}
      acoes={<><SeletorDia dia={dia} onChange={setDia} /><Button variant="outline" className="gap-1.5" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir lista</Button></>}
    >
      <div className="mb-8 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        <Numero rotulo="Previstos" valor={cafe.pessoasInclusas} detalhe="pessoas com café incluso" />
        <Numero rotulo="Sem café incluso" valor={cafe.pessoasSemCafe} detalhe={preco > 0 ? `avulso a ${brl(preco)} por pessoa` : "defina o preço avulso nos ajustes"} />
        <Numero rotulo="Já serviram" valor={servidas} />
        <Numero rotulo="Avulsos cobrados" valor={avulsos} detalhe={preco > 0 ? brl(avulsos * preco) : undefined} />
      </div>

      <Painel titulo="Lista da cozinha" acao={<span className="text-xs text-muted-foreground">Quem dormiu na noite anterior tem café nesta manhã, inclusive no dia da saída.</span>}>
        {ordenada.length ? (
          <ul className="divide-y divide-border">
            {ordenada.map((h) => {
              const r = reg.find((x) => x.hospedagem_id === h.id);
              return (
                <li key={h.id} className="flex items-center gap-4 px-4 py-3">
                  <span className="w-28 shrink-0 text-sm font-semibold tabular-nums">{nomeUnidade(h)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{h.hospede}</span>
                    <span className="text-xs text-muted-foreground">{h.pessoas} {h.pessoas === 1 ? "pessoa" : "pessoas"}{h.saida === dia ? " · sai hoje" : ""}</span>
                  </span>
                  {h.cafe_incluso ? <span className="rounded-full bg-[#2F8F5B]/10 px-2 py-0.5 text-[11px] font-medium text-[#2F8F5B]">Incluso</span> : <span className="rounded-full bg-[#B8893B]/15 px-2 py-0.5 text-[11px] font-medium text-[#7A5A22]">Avulso</span>}
                  {r ? (
                    <button onClick={() => void desfazer(h)} className="flex items-center gap-1 rounded-md bg-[#1E3D3A] px-3 py-1.5 text-xs font-medium text-[#F4EFE7] print:bg-transparent print:text-foreground"><Check className="h-3.5 w-3.5" /> Serviu</button>
                  ) : (
                    <Button size="sm" variant="outline" className="print:hidden" onClick={() => void servir(h)}>{h.cafe_incluso ? "Marcar servido" : preco > 0 ? `Servir e cobrar ${brl(preco * (h.pessoas || 1))}` : "Marcar servido"}</Button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <Vazio>Ninguém com café previsto nesta manhã.</Vazio>}
      </Painel>
    </Pagina>
  );
}
