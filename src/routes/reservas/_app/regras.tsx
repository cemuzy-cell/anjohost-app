import { createFileRoute } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { channelInfo, db } from "@/modules/reservas/lib/db";
import { brl } from "@/modules/reservas/lib/dates";
import type { Imovel, Politica, Promocao, TaxaExtra } from "@/modules/reservas/lib/hospedagem";
import { dataBR, falhou, imoveis } from "@/modules/reservas/lib/operacao";
import { RegrasReserva } from "@/modules/reservas/components/RegrasReserva";
import { ContratoModelo } from "@/modules/reservas/components/ContratoModelo";
import { PrecoAuto } from "@/modules/reservas/components/PrecoAuto";

export const Route = createFileRoute("/reservas/_app/regras")({
  head: () => ({ meta: [{ title: "Regras · Reservas · Anjo Host" }] }),
  component: RegrasPage,
});

type Im = Imovel & { politica_id: string | null };
type Canal = { id: string; canal: string; comissao_pct: number; markup_pct: number };

const COBRANCA: Record<TaxaExtra["cobranca"], string> = { por_estadia: "por estadia", por_noite: "por noite", por_hospede_noite: "por hóspede extra por noite", percentual: "% das diárias" };
const TIPOS_PROMO: Record<Promocao["tipo"], string> = { periodo: "Período", ultima_hora: "Última hora", antecedencia: "Reserva antecipada", estadia_longa: "Estadia longa", cupom: "Cupom" };

function RegrasPage() {
  const [ims, setIms] = useState<Im[] | null>(null);
  const [taxas, setTaxas] = useState<TaxaExtra[]>([]);
  const [pols, setPols] = useState<Politica[]>([]);
  const [promos, setPromos] = useState<Promocao[]>([]);
  const [canais, setCanais] = useState<Canal[]>([]);
  const [taxa, setTaxa] = useState<(Omit<TaxaExtra, "id"> & { id?: string }) | null>(null);
  const [pol, setPol] = useState<(Omit<Politica, "id"> & { id?: string }) | null>(null);
  const [promo, setPromo] = useState<(Omit<Promocao, "id"> & { id?: string }) | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [i, t, p, pr, c] = await Promise.all([
        imoveis(),
        db.from("fin_taxas_extras").select("*").order("created_at"),
        db.from("politicas_cancelamento").select("*").order("created_at"),
        db.from("promocoes").select("*").order("created_at"),
        db.from("fin_canais").select("id,canal,comissao_pct,markup_pct").order("canal"),
      ]);
      for (const r of [t, p, pr, c]) falhou(r.error);
      setIms(i);
      setTaxas(((t.data ?? []) as TaxaExtra[]).map((x) => ({ ...x, valor: Number(x.valor) })));
      setPols((p.data ?? []) as Politica[]);
      setPromos(((pr.data ?? []) as Promocao[]).map((x) => ({ ...x, desconto_pct: Number(x.desconto_pct) })));
      setCanais(((c.data ?? []) as Canal[]).map((x) => ({ ...x, comissao_pct: Number(x.comissao_pct), markup_pct: Number(x.markup_pct) })));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function salvar(tabela: string, obj: { id?: string } & Record<string, unknown>, fechar: () => void) {
    const { id, ...dados } = obj;
    const { error } = await (id ? db.from(tabela).update(dados).eq("id", id) : db.from(tabela).insert(dados));
    if (error) return void toast.error(error.message);
    toast.success("Salvo");
    fechar();
    void carregar();
  }
  async function apagar(tabela: string, id: string) {
    const { error } = await db.from(tabela).delete().eq("id", id);
    if (error) toast.error(error.message);
    else void carregar();
  }
  async function campoImovel(id: string, campos: Record<string, unknown>) {
    const { error } = await db.from("ch_listings").update(campos).eq("id", id);
    if (error) throw new Error(error.message);
    else { toast.success("Salvo"); setIms((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ...campos } as Im : x))); }
  }

  if (!ims) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const nomeIm = (ids: string[]) => (ids.length ? ids.map((id) => ims.find((i) => i.id === id)?.short_name || ims.find((i) => i.id === id)?.name).join(", ") : "todos os imóveis");

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho titulo="Regras" descricao="Regras de reserva, taxas extras, cancelamento, promoções, margem por canal, horários e contrato de reserva direta." />
      <Tabs defaultValue="reserva">
        <TabsList className="flex-wrap">
          <TabsTrigger value="reserva">Regras de reserva</TabsTrigger>
          <TabsTrigger value="preco-auto">Preço automático</TabsTrigger>
          <TabsTrigger value="taxas">Taxas extras</TabsTrigger>
          <TabsTrigger value="politicas">Cancelamento</TabsTrigger>
          <TabsTrigger value="promocoes">Promoções e cupons</TabsTrigger>
          <TabsTrigger value="canais">Margem por canal</TabsTrigger>
          <TabsTrigger value="imoveis">Horários e contratos</TabsTrigger>
          <TabsTrigger value="contrato">Contrato de reserva direta</TabsTrigger>
        </TabsList>

        <TabsContent value="reserva" className="mt-4">
          <RegrasReserva />
        </TabsContent>

        <TabsContent value="preco-auto" className="mt-4">
          <PrecoAuto />
        </TabsContent>

        <TabsContent value="contrato" className="mt-4">
          <ContratoModelo />
        </TabsContent>

        <TabsContent value="taxas" className="mt-4">
          <Cartao titulo="Taxas extras" acao={<Button size="sm" className="gap-1.5" onClick={() => setTaxa({ nome: "", cobranca: "por_estadia", valor: 0, a_partir_hospede: 0, imoveis: [], opcional: false, ativo: true })}><Plus className="h-4 w-4" /> Nova taxa</Button>}>
            {!taxas.length ? <Vazio>Nenhuma taxa. Exemplos: taxa pet, hóspede extra a partir do 3º, enxoval extra, ISS.</Vazio> : (
              <ul className="divide-y divide-border">
                {taxas.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <SwitchSalvar avisar={false} valor={t.ativo} onSalvar={(v) => salvar("fin_taxas_extras", { id: t.id, ativo: v }, () => {})} />
                    <div className="flex-1"><p className="font-medium">{t.nome}{t.opcional && <span className="ml-2 text-xs text-muted-foreground">(opcional)</span>}</p><p className="text-xs text-muted-foreground">{t.cobranca === "percentual" ? `${t.valor}%` : brl(t.valor, 2)} {COBRANCA[t.cobranca]}{t.cobranca === "por_hospede_noite" && t.a_partir_hospede ? ` a partir do ${t.a_partir_hospede}º` : ""} · {nomeIm(t.imoveis)}</p></div>
                    <Button size="sm" variant="ghost" onClick={() => setTaxa({ ...t })}>Editar</Button>
                    <Button size="icon" variant="ghost" onClick={() => void apagar("fin_taxas_extras", t.id)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </TabsContent>

        <TabsContent value="politicas" className="mt-4">
          <Cartao titulo="Políticas de cancelamento" acao={<Button size="sm" className="gap-1.5" onClick={() => setPol({ nome: "", padrao: !pols.length, regras: [{ dias_antes: 30, reembolso_pct: 100 }, { dias_antes: 7, reembolso_pct: 50 }] })}><Plus className="h-4 w-4" /> Nova política</Button>}>
            {!pols.length ? <Vazio>Nenhuma política. Ela define quanto devolver em reservas diretas canceladas (a tela Hóspedes mostra o valor na hora).</Vazio> : (
              <ul className="divide-y divide-border">
                {pols.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="flex-1"><p className="font-medium">{p.nome}{p.padrao && <span className="ml-2 rounded-full bg-[#D3A85B]/20 px-2 text-[11px] text-[#8a6420]">padrão</span>}</p>
                      <p className="text-xs text-muted-foreground">{[...p.regras].sort((a, b) => b.dias_antes - a.dias_antes).map((r) => `${r.dias_antes}+ dias antes: ${r.reembolso_pct}%`).join(" · ")} · menos que isso: sem reembolso</p></div>
                    <Button size="sm" variant="ghost" onClick={() => setPol({ ...p })}>Editar</Button>
                    <Button size="icon" variant="ghost" onClick={() => void apagar("politicas_cancelamento", p.id)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </TabsContent>

        <TabsContent value="promocoes" className="mt-4">
          <Cartao titulo="Promoções e cupons" acao={<Button size="sm" className="gap-1.5" onClick={() => setPromo({ nome: "", tipo: "ultima_hora", desconto_pct: 10, de: null, ate: null, dias: 3, min_noites: null, codigo: null, imoveis: [], ativo: true })}><Plus className="h-4 w-4" /> Nova promoção</Button>}>
            {!promos.length ? <Vazio>Nenhuma promoção. Use para reservas diretas: última hora, reserva antecipada, estadia longa ou cupom.</Vazio> : (
              <ul className="divide-y divide-border">
                {promos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <SwitchSalvar avisar={false} valor={p.ativo} onSalvar={(v) => salvar("promocoes", { id: p.id, ativo: v }, () => {})} />
                    <div className="flex-1"><p className="font-medium">{p.nome} · {p.desconto_pct}% off</p>
                      <p className="text-xs text-muted-foreground">{TIPOS_PROMO[p.tipo]}{p.tipo === "ultima_hora" ? ` (até ${p.dias ?? 3} dias antes)` : p.tipo === "antecedencia" ? ` (${p.dias ?? 60}+ dias antes)` : p.tipo === "cupom" ? ` · código ${p.codigo}` : ""}{p.de || p.ate ? ` · ${p.de ? dataBR(p.de) : "…"} a ${p.ate ? dataBR(p.ate) : "…"}` : ""}{p.min_noites ? ` · mín. ${p.min_noites} noites` : ""} · {nomeIm(p.imoveis)}</p></div>
                    <Button size="sm" variant="ghost" onClick={() => setPromo({ ...p })}>Editar</Button>
                    <Button size="icon" variant="ghost" onClick={() => void apagar("promocoes", p.id)}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </TabsContent>

        <TabsContent value="canais" className="mt-4">
          <Cartao titulo="Margem por canal">
            <p className="px-5 pt-3 text-xs text-muted-foreground">Quanto somar à diária em cada canal para cobrir a comissão. Exemplo com diária de R$ 300. A comissão é a mesma usada no Financeiro.</p>
            {!canais.length ? <Vazio>Abra o Financeiro uma vez para criar os canais.</Vazio> : (
              <table className="mt-2 w-full text-sm">
                <thead><tr className="border-b border-border text-left"><th className="px-5 py-2">Canal</th><th className="px-5 py-2 text-right">Comissão</th><th className="px-5 py-2 text-right">Margem</th><th className="px-5 py-2 text-right">Diária no canal</th><th className="px-5 py-2 text-right">Você recebe</th></tr></thead>
                <tbody>
                  {canais.map((c) => {
                    const preco = 300 * (1 + c.markup_pct / 100);
                    return (
                      <tr key={c.id} className="border-b border-border/60 last:border-0">
                        <td className="px-5 py-2">{channelInfo(c.canal).label}</td>
                        <td className="px-5 py-2 text-right tabular-nums">{c.comissao_pct}%</td>
                        <td className="px-5 py-2 text-right"><div className="ml-auto w-fit"><CampoSalvar className="h-8 w-20 text-right" valor={String(c.markup_pct)} validar={(t) => (t.trim() === "" || Number.isFinite(Number(t.replace(",", "."))) ? null : "Valor inválido")} onSalvar={async (t) => { const { error } = await db.from("fin_canais").update({ markup_pct: Number(t.replace(",", ".")) || 0 }).eq("id", c.id); if (error) throw new Error(error.message); void carregar(); }} /></div></td>
                        <td className="px-5 py-2 text-right tabular-nums">{brl(preco, 2)}</td>
                        <td className={"px-5 py-2 text-right tabular-nums " + (preco * (1 - c.comissao_pct / 100) < 300 ? "text-destructive" : "text-[#2F8F5B]")}>{brl(preco * (1 - c.comissao_pct / 100), 2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <p className="px-5 py-3 text-xs text-muted-foreground">Em "Regras de reserva", o botão "Enviar para a Channex" cria uma tarifa por canal com esta margem (derivada da tarifa padrão). Depois, na Channex, ligue cada canal à tarifa dele.</p>
          </Cartao>
        </TabsContent>

        <TabsContent value="imoveis" className="mt-4">
          <Cartao titulo="Horários padrão, política e contrato">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead><tr className="border-b border-border text-left"><th className="px-4 py-2">Imóvel</th><th className="px-4 py-2">Entrada a partir de</th><th className="px-4 py-2">Saída até</th><th className="px-4 py-2">Política de cancelamento</th><th className="px-4 py-2">Fim do contrato</th></tr></thead>
                <tbody>
                  {ims.filter((i) => i.active).map((i) => (
                    <tr key={i.id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-2 font-medium">{i.short_name || i.name}</td>
                      <td className="px-4 py-2"><CampoSalvar type="time" className="h-8 w-28" avisar={false} valor={i.hora_entrada_padrao ?? ""} onSalvar={(v) => campoImovel(i.id, { hora_entrada_padrao: v })} /></td>
                      <td className="px-4 py-2"><CampoSalvar type="time" className="h-8 w-28" avisar={false} valor={i.hora_saida_padrao ?? ""} onSalvar={(v) => campoImovel(i.id, { hora_saida_padrao: v })} /></td>
                      <td className="px-4 py-2"><SelectSalvar avisar={false} valor={i.politica_id ?? ""} onSalvar={(v) => campoImovel(i.id, { politica_id: v || null })} className="h-8 rounded-lg border border-border bg-card px-2 text-xs"><option value="">Padrão</option>{pols.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</SelectSalvar></td>
                      <td className="px-4 py-2"><CampoSalvar type="date" className="h-8 w-40" avisar={false} valor={i.contrato_fim ?? ""} onSalvar={(v) => campoImovel(i.id, { contrato_fim: v || null })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="px-4 py-3 text-xs text-muted-foreground">Os horários entram nas limpezas automáticas e nas mensagens; o fim do contrato gera alerta 60 dias antes.</p>
          </Cartao>
        </TabsContent>
      </Tabs>

      {/* taxa */}
      <Dialog open={!!taxa} onOpenChange={(o) => !o && setTaxa(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{taxa?.id ? "Editar taxa" : "Nova taxa extra"}</DialogTitle></DialogHeader>
          {taxa && (
            <div className="space-y-3">
              <Campo label="Nome"><Input value={taxa.nome} onChange={(e) => setTaxa({ ...taxa, nome: e.target.value })} placeholder="ex.: Taxa pet" /></Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Como cobra"><select value={taxa.cobranca} onChange={(e) => setTaxa({ ...taxa, cobranca: e.target.value as TaxaExtra["cobranca"] })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">{Object.entries(COBRANCA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
                <Campo label={taxa.cobranca === "percentual" ? "Percentual" : "Valor (R$)"}><Input type="number" min={0} step="0.01" value={taxa.valor} onChange={(e) => setTaxa({ ...taxa, valor: Number(e.target.value) })} /></Campo>
              </div>
              {taxa.cobranca === "por_hospede_noite" && <Campo label="Cobrar a partir de qual hóspede"><Input type="number" min={1} value={taxa.a_partir_hospede || 3} onChange={(e) => setTaxa({ ...taxa, a_partir_hospede: Number(e.target.value) })} /></Campo>}
              <ImoveisPicker ims={ims} valor={taxa.imoveis} onChange={(v) => setTaxa({ ...taxa, imoveis: v })} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={taxa.opcional} onChange={(e) => setTaxa({ ...taxa, opcional: e.target.checked })} /> opcional (o hóspede escolhe)</label>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setTaxa(null)}>Cancelar</Button><Button onClick={() => taxa && (taxa.nome.trim() ? void salvar("fin_taxas_extras", taxa, () => setTaxa(null)) : toast.error("Informe o nome"))}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* politica */}
      <Dialog open={!!pol} onOpenChange={(o) => !o && setPol(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{pol?.id ? "Editar política" : "Nova política"}</DialogTitle></DialogHeader>
          {pol && (
            <div className="space-y-3">
              <Campo label="Nome"><Input value={pol.nome} onChange={(e) => setPol({ ...pol, nome: e.target.value })} placeholder="ex.: Moderada" /></Campo>
              <Label className="text-[13px]">Faixas de reembolso</Label>
              {pol.regras.map((r, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  <Input type="number" min={0} className="h-9 w-20" value={r.dias_antes} onChange={(e) => setPol({ ...pol, regras: pol.regras.map((x, j) => (j === i ? { ...x, dias_antes: Number(e.target.value) } : x)) })} /> dias ou mais antes →
                  <Input type="number" min={0} max={100} className="h-9 w-20" value={r.reembolso_pct} onChange={(e) => setPol({ ...pol, regras: pol.regras.map((x, j) => (j === i ? { ...x, reembolso_pct: Number(e.target.value) } : x)) })} /> %
                  <Button size="icon" variant="ghost" onClick={() => setPol({ ...pol, regras: pol.regras.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button size="sm" variant="outline" onClick={() => setPol({ ...pol, regras: [...pol.regras, { dias_antes: 1, reembolso_pct: 0 }] })}>Adicionar faixa</Button>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pol.padrao} onChange={(e) => setPol({ ...pol, padrao: e.target.checked })} /> política padrão dos imóveis</label>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setPol(null)}>Cancelar</Button><Button onClick={async () => { if (!pol) return; if (!pol.nome.trim()) return void toast.error("Informe o nome"); if (pol.padrao) await db.from("politicas_cancelamento").update({ padrao: false }).neq("id", pol.id ?? "00000000-0000-0000-0000-000000000000"); void salvar("politicas_cancelamento", pol, () => setPol(null)); }}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* promocao */}
      <Dialog open={!!promo} onOpenChange={(o) => !o && setPromo(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{promo?.id ? "Editar promoção" : "Nova promoção"}</DialogTitle></DialogHeader>
          {promo && (
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_110px] gap-3">
                <Campo label="Nome"><Input value={promo.nome} onChange={(e) => setPromo({ ...promo, nome: e.target.value })} placeholder="ex.: Última hora" /></Campo>
                <Campo label="Desconto (%)"><Input type="number" min={0} max={90} value={promo.desconto_pct} onChange={(e) => setPromo({ ...promo, desconto_pct: Number(e.target.value) })} /></Campo>
              </div>
              <Campo label="Tipo"><select value={promo.tipo} onChange={(e) => setPromo({ ...promo, tipo: e.target.value as Promocao["tipo"] })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">{Object.entries(TIPOS_PROMO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
              {(promo.tipo === "ultima_hora" || promo.tipo === "antecedencia") && <Campo label={promo.tipo === "ultima_hora" ? "Até quantos dias antes da entrada" : "Com quantos dias ou mais de antecedência"}><Input type="number" min={0} value={promo.dias ?? ""} onChange={(e) => setPromo({ ...promo, dias: e.target.value ? Number(e.target.value) : null })} /></Campo>}
              {promo.tipo === "cupom" && <Campo label="Código do cupom"><Input value={promo.codigo ?? ""} onChange={(e) => setPromo({ ...promo, codigo: e.target.value.toUpperCase() })} placeholder="VERAO10" /></Campo>}
              <div className="grid grid-cols-3 gap-3">
                <Campo label="De"><Input type="date" value={promo.de ?? ""} onChange={(e) => setPromo({ ...promo, de: e.target.value || null })} /></Campo>
                <Campo label="Até"><Input type="date" value={promo.ate ?? ""} onChange={(e) => setPromo({ ...promo, ate: e.target.value || null })} /></Campo>
                <Campo label="Mín. noites"><Input type="number" min={1} value={promo.min_noites ?? ""} onChange={(e) => setPromo({ ...promo, min_noites: e.target.value ? Number(e.target.value) : null })} /></Campo>
              </div>
              <ImoveisPicker ims={ims} valor={promo.imoveis} onChange={(v) => setPromo({ ...promo, imoveis: v })} />
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setPromo(null)}>Cancelar</Button><Button onClick={() => promo && (promo.nome.trim() ? void salvar("promocoes", promo, () => setPromo(null)) : toast.error("Informe o nome"))}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function ImoveisPicker({ ims, valor, onChange }: { ims: Im[]; valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <Campo label="Imóveis (nenhum marcado = todos)">
      <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
        {ims.filter((i) => i.active).map((i) => {
          const on = valor.includes(i.id);
          return <button key={i.id} type="button" onClick={() => onChange(on ? valor.filter((x) => x !== i.id) : [...valor, i.id])} className={"rounded-full border px-3 py-1 text-xs " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{i.short_name || i.name}</button>;
        })}
      </div>
    </Campo>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
