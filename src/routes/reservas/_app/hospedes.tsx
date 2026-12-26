import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Loader2, MessageCircle, Search, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { channelInfo, db } from "@/modules/reservas/lib/db";
import { addDays, brl, todayKey } from "@/modules/reservas/lib/dates";
import { reembolso, type Imovel, type Politica, type Reserva } from "@/modules/reservas/lib/hospedagem";
import { dataBR, falhou, imoveis, reservasEntre, whatsappLink } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/hospedes")({
  head: () => ({ meta: [{ title: "Hóspedes · Reservas · Anjo Host" }] }),
  component: HospedesPage,
});

type Pedido = { id: string; booking_id: string; nome: string; preco: number; mensagem: string | null; status: "novo" | "aceito" | "recusado" | "pago"; created_at: string };
const FORMAS = ["Pix", "Cartão", "Transferência", "Dinheiro", "Link de pagamento"];

function HospedesPage() {
  const hoje = todayKey();
  const [rs, setRs] = useState<Reserva[] | null>(null);
  const [ims, setIms] = useState<(Imovel & { politica_id: string | null })[]>([]);
  const [pols, setPols] = useState<Politica[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [acomp, setAcomp] = useState<{ booking_id: string; nome: string; telefone: string | null; email: string | null }[]>([]);
  const [soDiretas, setSoDiretas] = useState(true);
  const [soAbertas, setSoAbertas] = useState(true);
  const [busca, setBusca] = useState("");
  const [pagar, setPagar] = useState<Reserva | null>(null);
  const [valor, setValor] = useState("");
  const [forma, setForma] = useState("Pix");
  const [data, setData] = useState(hoje);

  const carregar = useCallback(async () => {
    try {
      const [r, i, p, pd] = await Promise.all([
        reservasEntre(addDays(hoje, -365), addDays(hoje, 365)),
        imoveis(),
        db.from("politicas_cancelamento").select("*"),
        db.from("hosp_pedidos").select("*").order("created_at", { ascending: false }).limit(100),
      ]);
      const ac = await db.from("ch_reserva_hospedes").select("booking_id,nome,telefone,email").limit(2000);
      setAcomp((ac.data ?? []) as { booking_id: string; nome: string; telefone: string | null; email: string | null }[]);
      falhou(p.error);
      falhou(pd.error);
      setRs(r);
      setIms(i);
      setPols((p.data ?? []) as Politica[]);
      setPedidos(((pd.data ?? []) as Pedido[]).map((x) => ({ ...x, preco: Number(x.preco) })));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [hoje]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nome = useMemo(() => new Map(ims.map((i) => [i.id, i.short_name || i.name])), [ims]);
  const porId = useMemo(() => new Map((rs ?? []).map((r) => [r.id, r])), [rs]);
  const politicaDe = (listingId: string) => {
    const i = ims.find((x) => x.id === listingId);
    return pols.find((p) => p.id === i?.politica_id) ?? pols.find((p) => p.padrao);
  };

  const receber = (rs ?? []).filter((r) => r.status === "confirmada" && (!soDiretas || r.channel === "direto" || r.channel === "outro") && (!soAbertas || Number(r.total ?? 0) > Number(r.valor_pago)) && Number(r.total ?? 0) > 0 && r.check_out >= addDays(hoje, -60));
  const saldoTotal = receber.reduce((s, r) => s + Math.max(0, Number(r.total ?? 0) - Number(r.valor_pago)), 0);

  async function registrar() {
    if (!pagar) return;
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!(v > 0)) return void toast.error("Informe o valor recebido.");
    const { error } = await db.from("hosp_pagamentos").insert({ booking_id: pagar.id, valor: v, forma, data });
    if (error) return void toast.error(error.message);
    toast.success("Pagamento registrado");
    setPagar(null);
    void carregar();
  }

  // contatos: um por telefone/e-mail/nome
  const contatos = useMemo(() => {
    const m = new Map<string, { nome: string; phone: string | null; email: string | null; estadias: number; ultima: string; total: number }>();
    for (const r of rs ?? []) {
      if (r.status !== "confirmada") continue;
      const k = (r.phone ?? "").replace(/\D/g, "") || r.email?.toLowerCase() || r.guest_name.toLowerCase();
      const c = m.get(k) ?? { nome: r.guest_name, phone: r.phone, email: r.email, estadias: 0, ultima: r.check_in, total: 0 };
      c.estadias++;
      c.total += Number(r.total ?? 0);
      if (r.check_in > c.ultima) c.ultima = r.check_in;
      c.phone = c.phone || r.phone;
      c.email = c.email || r.email;
      m.set(k, c);
    }
    // acompanhantes com telefone ou e-mail também viram contato
    const porReserva = new Map((rs ?? []).map((r) => [r.id, r]));
    for (const a of acomp) {
      const r = porReserva.get(a.booking_id);
      if (!r || r.status !== "confirmada" || (!a.telefone && !a.email)) continue;
      const k = (a.telefone ?? "").replace(/\D/g, "") || a.email?.toLowerCase() || a.nome.toLowerCase();
      const c = m.get(k) ?? { nome: a.nome, phone: a.telefone, email: a.email, estadias: 0, ultima: r.check_in, total: 0 };
      c.estadias++;
      if (r.check_in > c.ultima) c.ultima = r.check_in;
      m.set(k, c);
    }
    const q = busca.trim().toLowerCase();
    return [...m.values()].filter((c) => !q || [c.nome, c.phone, c.email].some((v) => v?.toLowerCase().includes(q))).sort((a, b) => b.ultima.localeCompare(a.ultima));
  }, [rs, busca, acomp]);

  function baixarContatos() {
    const linhas = ["Nome;Telefone;E-mail;Estadias;Última entrada;Total gasto", ...contatos.map((c) => [c.nome, c.phone ?? "", c.email ?? "", c.estadias, dataBR(c.ultima), c.total.toFixed(2).replace(".", ",")].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";"))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + linhas.join("\n")], { type: "text/csv;charset=utf-8" }));
    a.download = "contatos-hospedes.csv";
    a.click();
  }

  if (!rs) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const novos = pedidos.filter((p) => p.status === "novo").length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho titulo="Hóspedes" descricao="Valores a receber das reservas diretas, pedidos de extras feitos pelo guia e a lista de contatos dos hóspedes." />
      <Tabs defaultValue="pagamentos">
        <TabsList>
          <TabsTrigger value="pagamentos">A receber ({receber.length})</TabsTrigger>
          <TabsTrigger value="pedidos">Pedidos de extras {novos ? `(${novos})` : ""}</TabsTrigger>
          <TabsTrigger value="contatos">Contatos ({contatos.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pagamentos" className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
            <span className="rounded-xl bg-primary px-4 py-2 text-primary-foreground">Saldo a receber: <b className="text-[#D3A85B]">{brl(saldoTotal, 2)}</b></span>
            <label className="flex items-center gap-2 text-muted-foreground"><input type="checkbox" checked={soDiretas} onChange={(e) => setSoDiretas(e.target.checked)} /> só reservas diretas (canais repassam sozinhos)</label>
            <label className="flex items-center gap-2 text-muted-foreground"><input type="checkbox" checked={soAbertas} onChange={(e) => setSoAbertas(e.target.checked)} /> só com saldo</label>
          </div>
          <Cartao>
            {!receber.length ? <Vazio>Nada a receber.</Vazio> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm">
                  <thead><tr className="border-b border-border text-left"><th className="px-4 py-3">Hóspede</th><th className="px-4 py-3">Imóvel</th><th className="px-4 py-3">Estadia</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Pago</th><th className="px-4 py-3 text-right">Saldo</th><th className="px-4 py-3">Se cancelar hoje</th><th /></tr></thead>
                  <tbody>
                    {receber.map((r) => {
                      const saldo = Number(r.total ?? 0) - Number(r.valor_pago);
                      const pol = politicaDe(r.listing_id);
                      const rb = reembolso(pol, r.check_in, hoje, Number(r.valor_pago));
                      const atrasado = saldo > 0 && r.check_in <= hoje;
                      const wa = whatsappLink(r.phone, `Olá, ${r.guest_name.split(" ")[0]}! Sobre a sua reserva de ${dataBR(r.check_in)} a ${dataBR(r.check_out)}: falta ${brl(saldo, 2)}. Posso te mandar os dados para pagamento?`);
                      return (
                        <tr key={r.id} className="border-b border-border/60 last:border-0">
                          <td className="px-4 py-2.5"><p className="font-medium">{r.guest_name}</p><span className={"rounded-full px-1.5 text-[10px] " + channelInfo(r.channel).className}>{channelInfo(r.channel).label}</span></td>
                          <td className="px-4 py-2.5">{nome.get(r.listing_id)}</td>
                          <td className="px-4 py-2.5 tabular-nums">{dataBR(r.check_in).slice(0, 5)} → {dataBR(r.check_out).slice(0, 5)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{brl(Number(r.total ?? 0), 2)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{brl(Number(r.valor_pago), 2)}</td>
                          <td className={"px-4 py-2.5 text-right font-semibold tabular-nums " + (atrasado ? "text-destructive" : "")}>{saldo > 0 ? brl(saldo, 2) : "quitado"}</td>
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">{pol ? `devolve ${rb.pct}% (${brl(rb.valor, 2)})` : "sem política"}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex justify-end gap-1">
                              {saldo > 0 && <Button size="sm" className="gap-1" onClick={() => { setPagar(r); setValor(saldo.toFixed(2).replace(".", ",")); setData(hoje); }}><Wallet className="h-3.5 w-3.5" /> Recebi</Button>}
                              {saldo > 0 && wa && <Button size="icon" variant="ghost" asChild title="Cobrar no WhatsApp"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
                              <Button size="icon" variant="ghost" asChild title="Contrato de locação"><a href={`/reservas/contrato/${r.id}`} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /></a></Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Cartao>
        </TabsContent>

        <TabsContent value="pedidos" className="mt-4">
          <Cartao>
            {!pedidos.length ? <Vazio>Nenhum pedido ainda. Os hóspedes pedem extras pelo guia (configure em Guia › Extras).</Vazio> : (
              <ul className="divide-y divide-border">
                {pedidos.map((p) => {
                  const r = porId.get(p.booking_id);
                  const wa = r ? whatsappLink(r.phone, `Olá, ${r.guest_name.split(" ")[0]}! Recebemos seu pedido de ${p.nome}. `) : null;
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <div className="min-w-[220px] flex-1">
                        <p className="font-medium">{p.nome} · {brl(p.preco, 2)}</p>
                        <p className="text-xs text-muted-foreground">{r ? `${r.guest_name} · ${nome.get(r.listing_id)} · ${dataBR(r.check_in)}` : "Reserva"} · pedido em {dataBR(p.created_at.slice(0, 10))}</p>
                        {p.mensagem && <p className="mt-0.5 text-xs italic text-muted-foreground">“{p.mensagem}”</p>}
                      </div>
                      <select value={p.status} onChange={async (e) => { const { error } = await db.from("hosp_pedidos").update({ status: e.target.value }).eq("id", p.id); if (error) toast.error(error.message); else void carregar(); }} className="h-8 rounded-lg border border-border bg-card px-2 text-xs">
                        <option value="novo">Novo</option><option value="aceito">Aceito</option><option value="pago">Pago</option><option value="recusado">Recusado</option>
                      </select>
                      {wa && <Button size="icon" variant="ghost" asChild title="Responder no WhatsApp"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
        </TabsContent>

        <TabsContent value="contatos" className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative max-w-sm flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, telefone ou e-mail" className="pl-9" /></div>
            <Button variant="outline" className="gap-2" onClick={baixarContatos}><Download className="h-4 w-4" /> CSV</Button>
          </div>
          <Cartao>
            {!contatos.length ? <Vazio>Nenhum contato.</Vazio> : (
              <ul className="divide-y divide-border">
                {contatos.slice(0, 300).map((c, i) => {
                  const wa = whatsappLink(c.phone, `Olá, ${c.nome.split(" ")[0]}! `);
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                      <div className="min-w-[200px] flex-1"><p className="font-medium">{c.nome}</p><p className="text-xs text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(" · ") || "sem contato"}</p></div>
                      <span className="text-xs text-muted-foreground">{c.estadias} estadia(s) · última {dataBR(c.ultima)}{c.estadias > 1 ? " · recorrente" : ""}</span>
                      {wa && <Button size="icon" variant="ghost" asChild><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /></a></Button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Cartao>
        </TabsContent>
      </Tabs>

      <Dialog open={!!pagar} onOpenChange={(o) => !o && setPagar(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Registrar pagamento</DialogTitle></DialogHeader>
          {pagar && <p className="text-sm text-muted-foreground">{pagar.guest_name} · {nome.get(pagar.listing_id)}</p>}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label className="text-[13px]">Valor (R$)</Label><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
              <div className="space-y-1.5"><Label className="text-[13px]">Data</Label><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
            </div>
            <div className="flex flex-wrap gap-1.5">{FORMAS.map((x) => <button key={x} type="button" onClick={() => setForma(x)} className={"rounded-full border px-3 py-1 text-xs " + (forma === x ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{x}</button>)}</div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setPagar(null)}>Cancelar</Button><Button onClick={() => void registrar()}>Registrar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
