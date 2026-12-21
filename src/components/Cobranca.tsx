import { locale, moeda } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Copy, Loader2, MessageCircle, Receipt, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Vazio } from "@/components/Painel";
import { PLANOS, sb, type Cliente } from "@/lib/access";

type Fatura = {
  id: string;
  cliente_id: string;
  competencia: string;
  descricao: string;
  valor: number;
  vencimento: string;
  status: "aberta" | "paga" | "cancelada";
  pago_em: string | null;
  forma_pagamento: string | null;
  observacao: string | null;
};

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const brl = (v: number) => v.toLocaleString(locale(), { style: "currency", currency: moeda() });
const dataBR = (d: string) => d.split("-").reverse().join("/");
function somarMes(m: string, n: number) {
  return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
}
const FORMAS = ["Pix", "Boleto", "Cartão", "Transferência", "Dinheiro"];

export function Cobranca({ clientes }: { clientes: Cliente[] }) {
  const [mes, setMes] = useState(hojeSP().slice(0, 7));
  const [faturas, setFaturas] = useState<Fatura[] | null>(null);
  const [gerando, setGerando] = useState(false);
  const [baixa, setBaixa] = useState<Fatura | null>(null);
  const [pagoEm, setPagoEm] = useState(hojeSP());
  const [forma, setForma] = useState("Pix");
  const [editar, setEditar] = useState<Fatura | null>(null);
  const [valorEd, setValorEd] = useState("");
  const [vencEd, setVencEd] = useState("");

  const porId = useMemo(() => new Map(clientes.map((c) => [c.id, c])), [clientes]);
  const cobraveis = clientes.filter((c) => c.ativo && c.plano !== "interno");
  const hoje = hojeSP();

  const carregar = useCallback(async () => {
    setFaturas(null);
    const { data, error } = await sb.from("ah_cobrancas").select("*").eq("competencia", `${mes}-01`).order("vencimento");
    if (error) return void toast.error(error.message);
    setFaturas(((data ?? []) as Fatura[]).map((f) => ({ ...f, valor: Number(f.valor) })));
  }, [mes]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const situacao = (f: Fatura) => (f.status === "aberta" && f.vencimento < hoje ? "atrasada" : f.status);
  const ativas = (faturas ?? []).filter((f) => f.status !== "cancelada");
  const soma = (l: Fatura[]) => l.reduce((s, f) => s + f.valor, 0);
  const previsto = soma(ativas);
  const recebido = soma(ativas.filter((f) => f.status === "paga"));
  const atrasado = soma(ativas.filter((f) => situacao(f) === "atrasada"));
  const semFatura = cobraveis.filter((c) => !(faturas ?? []).some((f) => f.cliente_id === c.id));

  async function gerar() {
    const alvos = semFatura.filter((c) => Number(c.mensalidade) > 0);
    if (!alvos.length) return void toast.message(semFatura.length ? "Os clientes sem fatura estão com mensalidade zerada. Ajuste em Editar." : "Todos os clientes ativos já têm fatura neste mês.");
    setGerando(true);
    const linhas = alvos.map((c) => ({
      cliente_id: c.id,
      competencia: `${mes}-01`,
      descricao: `Mensalidade ${MESES[+mes.slice(5, 7) - 1]}/${mes.slice(0, 4)} · plano ${PLANOS[c.plano]}`,
      valor: Number(c.mensalidade),
      vencimento: `${mes}-${String(c.dia_vencimento || 10).padStart(2, "0")}`,
    }));
    const { error } = await sb.from("ah_cobrancas").insert(linhas);
    setGerando(false);
    if (error) return void toast.error(error.message);
    toast.success(`${linhas.length} fatura(s) gerada(s)`);
    void carregar();
  }

  async function mudar(f: Fatura, campos: Partial<Fatura>, msg: string) {
    const { error } = await sb.from("ah_cobrancas").update(campos).eq("id", f.id);
    if (error) return void toast.error(error.message);
    toast.success(msg);
    void carregar();
  }

  function textoCobranca(f: Fatura) {
    const c = porId.get(f.cliente_id);
    return `Olá${c ? `, ${c.nome}` : ""}! Segue a fatura da Anjo Host referente a ${f.descricao.toLowerCase()}: ${brl(f.valor)}, com vencimento em ${dataBR(f.vencimento)}. Qualquer dúvida, é só chamar.`;
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center rounded-xl border border-[#E4DCCF] bg-white">
          <Button variant="ghost" size="icon" onClick={() => setMes(somarMes(mes, -1))} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[150px] text-center text-sm font-semibold">{MESES[+mes.slice(5, 7) - 1]} de {mes.slice(0, 4)}</span>
          <Button variant="ghost" size="icon" onClick={() => setMes(somarMes(mes, 1))} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <Button onClick={() => void gerar()} disabled={gerando || !faturas} className="gap-2">
          {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Receipt className="h-4 w-4" />} Gerar faturas do mês{semFatura.length ? ` (${semFatura.length})` : ""}
        </Button>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <Kpi titulo="Previsto" valor={brl(previsto)} nota={`${ativas.length} fatura(s)`} />
        <Kpi titulo="Recebido" valor={brl(recebido)} nota={previsto ? `${Math.round((recebido / previsto) * 100)}% do previsto` : "—"} destaque />
        <Kpi titulo="Em aberto" valor={brl(previsto - recebido)} nota="inclui as atrasadas" />
        <Kpi titulo="Atrasado" valor={brl(atrasado)} nota="vencidas e não pagas" alerta={atrasado > 0} />
      </div>

      {!faturas ? (
        <div className="flex justify-center py-16 text-[#6A6259]"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : !faturas.length ? (
        <Vazio>Nenhuma fatura neste mês. Use “Gerar faturas do mês” para criar a mensalidade de cada cliente ativo.</Vazio>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E4DCCF] bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-[#EEE8DE] text-left">
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {faturas.map((f) => {
                const s = situacao(f);
                const c = porId.get(f.cliente_id);
                const fone = (c?.telefone ?? "").replace(/\D/g, "");
                return (
                  <tr key={f.id} className={"border-b border-[#EEE8DE] last:border-0 " + (f.status === "cancelada" ? "opacity-50" : "")}>
                    <td className="px-4 py-3 font-medium">{c?.nome ?? "Cliente removido"}</td>
                    <td className="px-4 py-3 text-[#6A6259]">{f.descricao}</td>
                    <td className="px-4 py-3 tabular-nums">{dataBR(f.vencimento)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{brl(f.valor)}</td>
                    <td className="px-4 py-3">
                      <Selo s={s} />
                      {f.status === "paga" && f.pago_em && <span className="ml-2 text-xs text-[#6A6259]">{dataBR(f.pago_em)}{f.forma_pagamento ? ` · ${f.forma_pagamento}` : ""}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {f.status === "aberta" && (
                          <>
                            <Button size="sm" onClick={() => { setBaixa(f); setPagoEm(hojeSP()); setForma("Pix"); }} className="gap-1"><Check className="h-3.5 w-3.5" /> Recebido</Button>
                            {fone && (
                              <Button size="icon" variant="ghost" title="Cobrar no WhatsApp" asChild>
                                <a href={`https://wa.me/${fone.length <= 11 ? "55" + fone : fone}?text=${encodeURIComponent(textoCobranca(f))}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /></a>
                              </Button>
                            )}
                            <Button size="icon" variant="ghost" title="Copiar mensagem de cobrança" onClick={() => { void navigator.clipboard.writeText(textoCobranca(f)); toast.success("Mensagem copiada"); }}><Copy className="h-4 w-4" /></Button>
                            <Button size="sm" variant="ghost" onClick={() => { setEditar(f); setValorEd(String(f.valor).replace(".", ",")); setVencEd(f.vencimento); }}>Editar</Button>
                            <Button size="icon" variant="ghost" title="Cancelar fatura" onClick={() => void mudar(f, { status: "cancelada" }, "Fatura cancelada")}><X className="h-4 w-4" /></Button>
                          </>
                        )}
                        {f.status !== "aberta" && (
                          <Button size="sm" variant="ghost" className="gap-1" onClick={() => void mudar(f, { status: "aberta", pago_em: null, forma_pagamento: null }, "Fatura reaberta")}><Undo2 className="h-3.5 w-3.5" /> Reabrir</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {semFatura.length > 0 && faturas && faturas.length > 0 && (
        <p className="mt-3 text-xs text-[#6A6259]">Sem fatura neste mês: {semFatura.map((c) => c.nome).join(", ")}.</p>
      )}
      <p className="mt-2 text-xs text-[#6A6259]">A mensalidade e o dia de vencimento de cada cliente ficam em Clientes › Editar. O registro do pagamento é manual (Pix, boleto etc. recebidos fora do app).</p>

      <Dialog open={!!baixa} onOpenChange={(o) => !o && setBaixa(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Registrar recebimento</DialogTitle></DialogHeader>
          {baixa && <p className="text-sm text-[#6A6259]">{porId.get(baixa.cliente_id)?.nome} · {brl(baixa.valor)}</p>}
          <div className="space-y-3">
            <div className="space-y-1.5"><Label className="text-[13px]">Recebido em</Label><Input type="date" value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label className="text-[13px]">Forma</Label>
              <div className="flex flex-wrap gap-1.5">
                {FORMAS.map((x) => (
                  <button key={x} type="button" onClick={() => setForma(x)} className={"rounded-full border px-3 py-1 text-xs font-medium " + (forma === x ? "border-[#1E3D3A] bg-[#1E3D3A] text-[#F4EFE7]" : "border-[#D8CFC2] bg-white text-[#6A6259]")}>{x}</button>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBaixa(null)}>Cancelar</Button>
            <Button onClick={() => { if (baixa) void mudar(baixa, { status: "paga", pago_em: pagoEm, forma_pagamento: forma }, "Recebimento registrado"); setBaixa(null); }}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Editar fatura</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label className="text-[13px]">Valor (R$)</Label><Input inputMode="decimal" value={valorEd} onChange={(e) => setValorEd(e.target.value)} /></div>
            <div className="space-y-1.5"><Label className="text-[13px]">Vencimento</Label><Input type="date" value={vencEd} onChange={(e) => setVencEd(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditar(null)}>Cancelar</Button>
            <Button onClick={() => {
              const v = Number(valorEd.replace(/\./g, "").replace(",", "."));
              if (!(v >= 0) || !vencEd) return void toast.error("Confira valor e vencimento.");
              if (editar) void mudar(editar, { valor: v, vencimento: vencEd }, "Fatura atualizada");
              setEditar(null);
            }}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Selo({ s }: { s: string }) {
  const m: Record<string, [string, string]> = {
    aberta: ["Em aberto", "bg-[#EEE8DE] text-[#1E3D3A]"],
    atrasada: ["Atrasada", "bg-[#B42318]/10 text-[#B42318]"],
    paga: ["Paga", "bg-[#2F8F5B]/12 text-[#2F8F5B]"],
    cancelada: ["Cancelada", "bg-[#6A6259]/10 text-[#6A6259]"],
  };
  const [t, c] = m[s] ?? ["—", ""];
  return <span className={"rounded-full px-2 py-0.5 text-xs font-medium " + c}>{t}</span>;
}

function Kpi({ titulo, valor, nota, destaque, alerta }: { titulo: string; valor: string; nota: string; destaque?: boolean; alerta?: boolean }) {
  return (
    <div className={"rounded-2xl border p-4 " + (destaque ? "border-[#1E3D3A] bg-[#1E3D3A] text-[#F4EFE7]" : "border-[#E4DCCF] bg-white")}>
      <p className={"text-xs font-medium " + (destaque ? "text-[#F4EFE7]/70" : "text-[#6A6259]")}>{titulo}</p>
      <p className={"mt-1 font-display text-2xl font-semibold tabular-nums " + (destaque ? "text-[#D3A85B]" : alerta ? "text-[#B42318]" : "text-[#1A201E]")}>{valor}</p>
      <p className={"mt-0.5 text-[11px] " + (destaque ? "text-[#F4EFE7]/60" : "text-[#6A6259]")}>{nota}</p>
    </div>
  );
}
