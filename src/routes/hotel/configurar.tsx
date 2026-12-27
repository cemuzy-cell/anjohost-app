import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { brl } from "@/modules/reservas/lib/dates";
import { ajustarLeitos, carregarEstrutura, salvarConfig, salvarItem, salvarQuarto } from "@/modules/hotel/lib/db";
import { CATEGORIAS, type Categoria, type ConfigHotel, type Item, type Quarto } from "@/modules/hotel/lib/hotel";
import { Pagina, Painel, Vazio } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel/configurar")({
  head: () => ({ meta: [{ title: "Quartos e ajustes · Hotel · Anjo Host" }] }),
  component: ConfigurarPage,
});

type Estrutura = Awaited<ReturnType<typeof carregarEstrutura>>;
type FormQuarto = Partial<Quarto> & { camas: number };
const campo = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const dinheiro = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;

function ConfigurarPage() {
  const [est, setEst] = useState<Estrutura | null>(null);
  const [fq, setFq] = useState<FormQuarto | null>(null);
  const [fi, setFi] = useState<Partial<Item> | null>(null);
  const [cfg, setCfg] = useState<ConfigHotel | null>(null);

  const recarregar = useCallback(async () => {
    try { const e = await carregarEstrutura(); setEst(e); setCfg(e.config); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao carregar."); }
  }, []);
  useEffect(() => void recarregar(), [recarregar]);

  const camasDe = (id: string) => est?.leitos.filter((l) => l.quarto_id === id && l.ativo).length ?? 0;

  async function salvarQ() {
    if (!fq || !est) return;
    if (!fq.nome?.trim()) return void toast.error("Dê um nome ao quarto.");
    try {
      const id = await salvarQuarto({ ...fq, capacidade: fq.tipo === "dormitorio" ? fq.camas : fq.capacidade ?? 2 });
      if (fq.tipo === "dormitorio") await ajustarLeitos(id, fq.camas, est.leitos);
      toast.success("Quarto salvo."); setFq(null); void recarregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }
  async function salvarI() {
    if (!fi?.nome?.trim()) return void toast.error("Dê um nome ao item.");
    try { await salvarItem(fi); setFi(null); void recarregar(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }
  async function salvarC() {
    if (!cfg) return;
    try { await salvarConfig(cfg); toast.success("Ajustes salvos."); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); }
  }

  return (
    <Pagina titulo="Quartos e ajustes" sub="Quartos privativos, dormitórios e camas, cardápio de consumo e horários.">
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Painel titulo="Quartos" acao={<Button size="sm" className="gap-1" onClick={() => setFq({ tipo: "privativo", capacidade: 2, camas: 6, diaria: 0, cafe_incluso: true, ativo: true, ordem: (est?.quartos.length ?? 0) + 1 })}><Plus className="h-4 w-4" /> Quarto</Button>}>
          {est?.quartos.length ? (
            <ul className="divide-y divide-border">
              {est.quartos.map((q) => (
                <li key={q.id}>
                  <button onClick={() => setFq({ ...q, camas: camasDe(q.id) || 6 })} className={"flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-secondary/50" + (q.ativo ? "" : " opacity-50")}>
                    <span className="w-28 shrink-0 text-sm font-semibold">{q.nome}</span>
                    <span className="flex-1 text-sm text-muted-foreground">{q.tipo === "dormitorio" ? `Dormitório · ${camasDe(q.id)} camas` : `Privativo · até ${q.capacidade} pessoas`}{q.andar ? ` · ${q.andar}` : ""}</span>
                    <span className="text-sm tabular-nums">{brl(q.diaria)}<span className="text-xs text-muted-foreground">{q.tipo === "dormitorio" ? " /cama" : " /noite"}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Vazio>Nenhum quarto ainda.</Vazio>}
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Horários e café">
            {cfg && (
              <div className="grid grid-cols-2 gap-3 p-4">
                <div className="space-y-1.5"><Label>Check-in a partir de</Label><Input type="time" value={cfg.hora_checkin.slice(0, 5)} onChange={(e) => setCfg({ ...cfg, hora_checkin: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Check-out até</Label><Input type="time" value={cfg.hora_checkout.slice(0, 5)} onChange={(e) => setCfg({ ...cfg, hora_checkout: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Café começa</Label><Input type="time" value={cfg.cafe_inicio.slice(0, 5)} onChange={(e) => setCfg({ ...cfg, cafe_inicio: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Café termina</Label><Input type="time" value={cfg.cafe_fim.slice(0, 5)} onChange={(e) => setCfg({ ...cfg, cafe_fim: e.target.value })} /></div>
                <div className="col-span-2 space-y-1.5"><Label>Café avulso (por pessoa)</Label><Input inputMode="decimal" value={String(cfg.cafe_preco_avulso).replace(".", ",")} onChange={(e) => setCfg({ ...cfg, cafe_preco_avulso: dinheiro(e.target.value) })} /></div>
                <Button className="col-span-2" variant="outline" onClick={() => void salvarC()}>Salvar ajustes</Button>
              </div>
            )}
          </Painel>

          <Painel titulo="Cardápio de consumo" acao={<Button size="sm" variant="outline" className="gap-1" onClick={() => setFi({ categoria: "frigobar", preco: 0, ativo: true })}><Plus className="h-4 w-4" /> Item</Button>}>
            {est?.itens.length ? (
              <ul className="divide-y divide-border">
                {est.itens.map((i) => (
                  <li key={i.id}>
                    <button onClick={() => setFi(i)} className={"flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-secondary/50" + (i.ativo ? "" : " opacity-50")}>
                      <span className="flex-1">{i.nome}</span>
                      <span className="text-xs text-muted-foreground">{CATEGORIAS[i.categoria]}</span>
                      <span className="w-20 text-right tabular-nums">{brl(i.preco)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Vazio>Cadastre bebidas, lavanderia, passeios…</Vazio>}
          </Painel>
        </div>
      </div>

      <Dialog open={!!fq} onOpenChange={(o) => !o && setFq(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle className="font-display text-xl font-medium">{fq?.id ? "Editar quarto" : "Novo quarto"}</DialogTitle></DialogHeader>
          {fq && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1 text-sm">
                {(["privativo", "dormitorio"] as const).map((t) => (
                  <button key={t} onClick={() => setFq({ ...fq, tipo: t })} className={"rounded-md py-1.5 font-medium " + (fq.tipo === t ? "bg-card shadow-sm" : "text-muted-foreground")}>{t === "privativo" ? "Privativo" : "Dormitório"}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Nome</Label><Input value={fq.nome ?? ""} onChange={(e) => setFq({ ...fq, nome: e.target.value })} placeholder={fq.tipo === "dormitorio" ? "Dorm Misto 6" : "101"} /></div>
                <div className="space-y-1.5"><Label>Andar / ala</Label><Input value={fq.andar ?? ""} onChange={(e) => setFq({ ...fq, andar: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {fq.tipo === "dormitorio"
                  ? <div className="space-y-1.5"><Label>Camas</Label><Input type="number" min={1} max={40} value={fq.camas} onChange={(e) => setFq({ ...fq, camas: Number(e.target.value) || 1 })} /></div>
                  : <div className="space-y-1.5"><Label>Capacidade</Label><Input type="number" min={1} max={12} value={fq.capacidade ?? 2} onChange={(e) => setFq({ ...fq, capacidade: Number(e.target.value) || 1 })} /></div>}
                <div className="space-y-1.5"><Label>{fq.tipo === "dormitorio" ? "Diária por cama" : "Diária"}</Label><Input inputMode="decimal" value={String(fq.diaria ?? 0).replace(".", ",")} onChange={(e) => setFq({ ...fq, diaria: dinheiro(e.target.value) })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fq.cafe_incluso ?? true} onChange={(e) => setFq({ ...fq, cafe_incluso: e.target.checked })} /> Café da manhã incluso na diária</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fq.ativo ?? true} onChange={(e) => setFq({ ...fq, ativo: e.target.checked })} /> Ativo (aparece no mapa)</label>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setFq(null)}>Cancelar</Button><Button onClick={() => void salvarQ()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!fi} onOpenChange={(o) => !o && setFi(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle className="font-display text-xl font-medium">{fi?.id ? "Editar item" : "Novo item"}</DialogTitle></DialogHeader>
          {fi && (
            <div className="space-y-3.5">
              <div className="space-y-1.5"><Label>Nome</Label><Input value={fi.nome ?? ""} onChange={(e) => setFi({ ...fi, nome: e.target.value })} placeholder="Água mineral 500 ml" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Categoria</Label><select className={campo} value={fi.categoria ?? "outros"} onChange={(e) => setFi({ ...fi, categoria: e.target.value as Categoria })}>{(Object.keys(CATEGORIAS) as Categoria[]).map((c) => <option key={c} value={c}>{CATEGORIAS[c]}</option>)}</select></div>
                <div className="space-y-1.5"><Label>Preço</Label><Input inputMode="decimal" value={String(fi.preco ?? 0).replace(".", ",")} onChange={(e) => setFi({ ...fi, preco: dinheiro(e.target.value) })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fi.ativo ?? true} onChange={(e) => setFi({ ...fi, ativo: e.target.checked })} /> Ativo</label>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setFi(null)}>Cancelar</Button><Button onClick={() => void salvarI()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}
