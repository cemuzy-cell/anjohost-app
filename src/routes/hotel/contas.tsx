import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Trash2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addDays, brl, todayKey } from "@/modules/reservas/lib/dates";
import { apagarConsumo, carregarConsumos, carregarEstrutura, carregarHospedagens, lancarConsumo, mudarStatus, salvarGovernanca } from "@/modules/hotel/lib/db";
import { CATEGORIAS, noites, STATUS_HOSP, totalConta, type Categoria, type Consumo, type Hospedagem } from "@/modules/hotel/lib/hotel";
import { CANAIS, dataCurta, Pagina, Painel, Vazio } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel/contas")({
  validateSearch: (s) => z.object({ h: z.string().optional() }).parse(s),
  head: () => ({ meta: [{ title: "Contas · Hotel · Anjo Host" }] }),
  component: ContasPage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;
const FORMAS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Pago no canal"];
const campo = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function ContasPage() {
  const { h: inicial } = Route.useSearch();
  const hoje = todayKey();
  const [est, setEst] = useState<Estrutura | null>(null);
  const [hs, setHs] = useState<Hospedagem[]>([]);
  const [cs, setCs] = useState<Consumo[]>([]);
  const [sel, setSel] = useState<string | null>(inicial ?? null);
  const [busca, setBusca] = useState("");
  const [item, setItem] = useState("");
  const [desc, setDesc] = useState("");
  const [valor, setValor] = useState("");
  const [qtd, setQtd] = useState("1");
  const [forma, setForma] = useState(FORMAS[0]!);

  const recarregar = useCallback(async () => {
    try {
      const [e, h] = await Promise.all([carregarEstrutura(), carregarHospedagens(addDays(hoje, -30), addDays(hoje, 60))]);
      const abertas = h.filter((x) => x.status === "hospedado" || (x.status === "finalizada" && x.saida >= addDays(hoje, -7)) || x.id === sel);
      setEst(e); setHs(abertas);
      setCs(await carregarConsumos(abertas.map((x) => x.id)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar as contas.");
    }
  }, [hoje, sel]);
  useEffect(() => void recarregar(), [recarregar]);

  const nomeUnidade = (h: Hospedagem) => {
    const q = est?.quartos.find((x) => x.id === h.quarto_id);
    const l = est?.leitos.find((x) => x.id === h.leito_id);
    return `${q?.nome ?? ""}${l ? ` · ${l.nome}` : ""}`;
  };
  const lista = useMemo(() => hs.filter((h) => !busca || `${h.hospede} ${nomeUnidade(h)}`.toLowerCase().includes(busca.toLowerCase())).sort((a, b) => (a.status === b.status ? a.saida.localeCompare(b.saida) : a.status === "hospedado" ? -1 : 1)), [hs, busca, est]); // eslint-disable-line react-hooks/exhaustive-deps
  const h = hs.find((x) => x.id === sel) ?? null;
  const consumos = cs.filter((c) => c.hospedagem_id === sel);
  const conta = h ? totalConta(h, consumos) : null;

  function escolherItem(id: string) {
    setItem(id);
    const it = est?.itens.find((x) => x.id === id);
    if (it) { setDesc(it.nome); setValor(String(it.preco).replace(".", ",")); }
  }

  async function lancar() {
    if (!h) return;
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    const q = Number(qtd.replace(",", "."));
    if (!desc.trim() || !v || !q) return void toast.error("Informe o item, a quantidade e o valor.");
    const it = est?.itens.find((x) => x.id === item);
    try {
      await lancarConsumo({ hospedagem_id: h.id, item_id: it?.id ?? null, descricao: desc.trim(), categoria: it?.categoria ?? "outros", quantidade: q, valor_unit: v });
      setItem(""); setDesc(""); setValor(""); setQtd("1");
      void recarregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  async function fechar() {
    if (!h) return;
    try {
      await mudarStatus(h.id, "finalizada", { pago: true, forma_pagamento: forma });
      await salvarGovernanca({ quarto_id: h.quarto_id, data: hoje, tipo: "saida", status: "sujo" });
      toast.success(`Conta de ${h.hospede.split(" ")[0]} fechada e check-out feito.`);
      void recarregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  return (
    <Pagina titulo="Contas dos hóspedes" sub="Lance o consumo durante a estadia e feche a conta no check-out.">
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Painel>
          <div className="border-b border-border p-3">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Buscar hóspede ou quarto" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
          </div>
          {lista.length ? (
            <ul className="max-h-[65dvh] divide-y divide-border overflow-y-auto">
              {lista.map((x) => (
                <li key={x.id}>
                  <button onClick={() => setSel(x.id)} className={"w-full px-4 py-3 text-left transition " + (x.id === sel ? "bg-secondary" : "hover:bg-secondary/50")}>
                    <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{x.hospede}</span>{x.status === "finalizada" && <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Fechada</span>}</span>
                    <span className="text-xs text-muted-foreground">{nomeUnidade(x)} · sai {dataCurta(x.saida)}{x.saida === hoje && x.status === "hospedado" ? " (hoje)" : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Vazio>Nenhuma conta aberta.</Vazio>}
        </Painel>

        {h && conta ? (
          <Painel titulo={<span className="font-display text-lg font-medium">{h.hospede}</span>} acao={<span className="text-xs text-muted-foreground">{STATUS_HOSP[h.status]}{h.pago ? ` · pago (${h.forma_pagamento})` : ""}</span>}>
            <div className="grid gap-x-6 gap-y-1 border-b border-border px-4 py-3 text-sm sm:grid-cols-3">
              <p><span className="text-muted-foreground">Quarto: </span>{nomeUnidade(h)}</p>
              <p><span className="text-muted-foreground">Período: </span>{dataCurta(h.entrada)} a {dataCurta(h.saida)} ({noites(h)} {noites(h) === 1 ? "noite" : "noites"})</p>
              <p><span className="text-muted-foreground">Canal: </span>{CANAIS[h.canal] ?? h.canal}</p>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                <tr><td className="px-4 py-2.5">Diárias · {noites(h)} × {brl(h.diaria)}</td><td className="px-4 py-2.5 text-right tabular-nums">{brl(conta.diarias)}</td><td className="w-10" /></tr>
                {consumos.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5">{c.descricao}{c.quantidade !== 1 ? ` · ${c.quantidade} × ${brl(c.valor_unit)}` : ""} <span className="ml-1 text-xs text-muted-foreground">{CATEGORIAS[c.categoria as Categoria] ?? ""}</span></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{brl(c.quantidade * c.valor_unit)}</td>
                    <td className="pr-3 text-right">{h.status !== "finalizada" && <button onClick={() => void apagarConsumo(c.id).then(recarregar)} className="text-muted-foreground hover:text-destructive" aria-label="Remover"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
                <tr className="bg-secondary/60 font-semibold"><td className="px-4 py-3">Total</td><td className="px-4 py-3 text-right font-display text-lg tabular-nums">{brl(conta.total)}</td><td /></tr>
              </tbody>
            </table>

            {h.status !== "finalizada" && (
              <>
                <div className="border-t border-border px-4 py-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Lançar consumo</p>
                  <div className="grid gap-2 sm:grid-cols-[1.2fr_1.4fr_70px_100px_auto]">
                    <select className={campo} value={item} onChange={(e) => escolherItem(e.target.value)}>
                      <option value="">Item do cardápio…</option>
                      {(Object.keys(CATEGORIAS) as Categoria[]).map((cat) => {
                        const its = (est?.itens ?? []).filter((i) => i.ativo && i.categoria === cat);
                        return its.length ? <optgroup key={cat} label={CATEGORIAS[cat]}>{its.map((i) => <option key={i.id} value={i.id}>{i.nome} · {brl(i.preco)}</option>)}</optgroup> : null;
                      })}
                    </select>
                    <Input placeholder="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} />
                    <Input placeholder="Qtd" inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} />
                    <Input placeholder="Valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
                    <Button onClick={() => void lancar()} className="gap-1"><Plus className="h-4 w-4" /> Lançar</Button>
                  </div>
                </div>
                {h.status === "hospedado" && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-4">
                    <select className={campo + " w-auto"} value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select>
                    <Button onClick={() => void fechar()}>Receber {brl(conta.total)} e fazer check-out</Button>
                  </div>
                )}
              </>
            )}
          </Painel>
        ) : (
          <Painel><Vazio>Escolha um hóspede para ver a conta.</Vazio></Painel>
        )}
      </div>
    </Pagina>
  );
}
