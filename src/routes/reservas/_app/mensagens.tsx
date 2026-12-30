import { createFileRoute } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Loader2, MessageCircle, Pencil, Plus, SkipForward, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { CHANNELS, channelInfo, db } from "@/modules/reservas/lib/db";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import { GATILHOS, MODELOS_PADRAO, VARIAVEIS, filaDeMensagens, renderizar, type Envio, type Imovel, type ItemFila, type Modelo, type Reserva } from "@/modules/reservas/lib/hospedagem";
import { appUrl, dataBR, envios, imoveis, modelos, reservasEntre, whatsappLink } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/mensagens")({
  head: () => ({ meta: [{ title: "Mensagens · Reservas · Anjo Host" }] }),
  component: MensagensPage,
});

const SITUACAO: Record<ItemFila["situacao"], [string, string]> = {
  atrasada: ["Atrasada", "bg-destructive/10 text-destructive"],
  hoje: ["Hoje", "bg-[#D3A85B]/20 text-[#8a6420]"],
  proxima: ["Próxima", "bg-secondary text-muted-foreground"],
  enviada: ["Enviada", "bg-[#2F8F5B]/12 text-[#2F8F5B]"],
  pulada: ["Pulada", "bg-muted text-muted-foreground"],
};

function MensagensPage() {
  const hoje = todayKey();
  const [ms, setMs] = useState<Modelo[] | null>(null);
  const [rs, setRs] = useState<Reserva[]>([]);
  const [ev, setEv] = useState<Envio[]>([]);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [editar, setEditar] = useState<(Omit<Modelo, "id"> & { id?: string }) | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [m, r, i] = await Promise.all([modelos(), reservasEntre(addDays(hoje, -40), addDays(hoje, 60)), imoveis()]);
      setMs(m);
      setRs(r);
      setIms(i);
      setEv(await envios(r.map((x) => x.id)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar mensagens");
    }
  }, [hoje]);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const im = useMemo(() => new Map(ims.map((i) => [i.id, i])), [ims]);
  const fila = useMemo(() => (ms ? filaDeMensagens(ms, rs, ev, hoje, 3) : []), [ms, rs, ev, hoje]);
  const aFazer = fila.filter((f) => f.situacao === "atrasada" || f.situacao === "hoje").length;

  async function marcar(f: ItemFila, status: "enviada" | "pulada") {
    const { error } = await db.from("msg_envios").upsert({ modelo_id: f.modelo.id, booking_id: f.reserva.id, status }, { onConflict: "modelo_id,booking_id" });
    if (error) return void toast.error(error.message);
    setEv((l) => [...l.filter((e) => !(e.modelo_id === f.modelo.id && e.booking_id === f.reserva.id)), { id: "x", modelo_id: f.modelo.id, booking_id: f.reserva.id, status, enviada_em: new Date().toISOString() }]);
  }

  async function criarPadrao() {
    const { error } = await db.from("msg_modelos").insert(MODELOS_PADRAO);
    if (error) return void toast.error(error.message);
    toast.success("Régua padrão criada. Ajuste os textos como preferir.");
    void carregar();
  }

  async function salvar() {
    if (!editar) return;
    if (!editar.nome.trim() || !editar.texto.trim()) return void toast.error("Informe nome e texto.");
    const { id, ...dados } = editar;
    const q = id ? db.from("msg_modelos").update(dados).eq("id", id) : db.from("msg_modelos").insert(dados);
    const { error } = await q;
    if (error) return void toast.error(error.message);
    toast.success("Mensagem salva");
    setEditar(null);
    void carregar();
  }

  if (!ms) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Mensagens"
        descricao="Régua de comunicação com o hóspede. O app monta cada mensagem com os dados da reserva e avisa quando enviar; você manda pelo WhatsApp com um toque."
      />
      <Tabs defaultValue={ms.length ? "fila" : "regua"}>
        <TabsList>
          <TabsTrigger value="fila">Para enviar {aFazer ? `(${aFazer})` : ""}</TabsTrigger>
          <TabsTrigger value="regua">Régua ({ms.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="fila" className="mt-4">
          {!ms.length ? (
            <Cartao><Vazio>Crie a régua de mensagens na aba “Régua” para começar.</Vazio></Cartao>
          ) : !fila.length ? (
            <Cartao><Vazio>Nenhuma mensagem para hoje nem para os próximos 3 dias.</Vazio></Cartao>
          ) : (
            <div className="space-y-3">
              {fila.map((f) => {
                const texto = renderizar(f.modelo.texto, f.reserva, im.get(f.reserva.listing_id), appUrl());
                const wa = whatsappLink(f.reserva.phone, texto);
                const c = channelInfo(f.reserva.channel);
                const feito = f.situacao === "enviada" || f.situacao === "pulada";
                return (
                  <div key={`${f.modelo.id}-${f.reserva.id}`} className={"rounded-2xl border border-border bg-card p-4 " + (feito ? "opacity-60" : "")}>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + SITUACAO[f.situacao][1]}>{SITUACAO[f.situacao][0]}</span>
                      <span className="font-medium">{f.modelo.nome}</span>
                      <span className="text-sm text-muted-foreground">· {f.reserva.guest_name} · {im.get(f.reserva.listing_id)?.short_name || im.get(f.reserva.listing_id)?.name} · {dataBR(f.data)} às {f.modelo.hora}</span>
                      <span className={"ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium " + c.className}>{c.label}</span>
                    </div>
                    <p className="whitespace-pre-wrap rounded-xl bg-secondary/60 p-3 text-sm leading-relaxed">{texto}</p>
                    {!feito && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {wa ? (
                          <Button size="sm" asChild className="gap-1.5" onClick={() => void marcar(f, "enviada")}>
                            <a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> Enviar no WhatsApp</a>
                          </Button>
                        ) : (
                          <span className="self-center text-xs text-muted-foreground">Sem telefone na reserva{f.reserva.channel !== "direto" ? " (use a caixa de mensagens do canal)" : ""}</span>
                        )}
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { void navigator.clipboard.writeText(texto); toast.success("Mensagem copiada"); }}><Copy className="h-4 w-4" /> Copiar</Button>
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void marcar(f, "enviada")}><Check className="h-4 w-4" /> Marcar enviada</Button>
                        <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => void marcar(f, "pulada")}><SkipForward className="h-4 w-4" /> Pular</Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="regua" className="mt-4">
          <div className="mb-3 flex flex-wrap gap-2">
            <Button className="gap-2" onClick={() => setEditar({ nome: "", gatilho: "antes_entrada", dias: 1, hora: "10:00", canais: [], imoveis: [], texto: "", ativo: true, ordem: ms.length + 1 })}><Plus className="h-4 w-4" /> Nova mensagem</Button>
            {!ms.length && <Button variant="outline" className="gap-2" onClick={() => void criarPadrao()}><Wand2 className="h-4 w-4" /> Criar régua padrão (5 mensagens)</Button>}
          </div>
          {!ms.length ? (
            <Cartao><Vazio>Nenhuma mensagem na régua ainda.</Vazio></Cartao>
          ) : (
            <Cartao>
              <ul className="divide-y divide-border">
                {ms.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                    <SwitchSalvar valor={m.ativo} onSalvar={async (v) => { const { error } = await db.from("msg_modelos").update({ ativo: v }).eq("id", m.id); if (error) throw new Error(error.message); void carregar(); }} />
                    <div className="min-w-[240px] flex-1">
                      <p className="font-medium">{m.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {GATILHOS[m.gatilho]}{["antes_entrada", "durante", "apos_saida"].includes(m.gatilho) ? ` · ${m.dias} dia(s)` : ""} · às {m.hora}
                        {m.canais.length ? ` · ${m.canais.map((c) => channelInfo(c).label).join(", ")}` : " · todos os canais"}
                        {m.imoveis.length ? ` · ${m.imoveis.length} imóvel(is)` : ""}
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.texto}</p>
                    </div>
                    <Button size="icon" variant="ghost" title="Editar" onClick={() => setEditar({ ...m })}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" title="Apagar" onClick={async () => { const { error } = await db.from("msg_modelos").delete().eq("id", m.id); if (error) toast.error(error.message); else void carregar(); }}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{editar?.id ? "Editar mensagem" : "Nova mensagem"}</DialogTitle></DialogHeader>
          {editar && (
            <div className="space-y-3">
              <Campo label="Nome"><Input value={editar.nome} onChange={(e) => setEditar({ ...editar, nome: e.target.value })} placeholder="ex.: Instruções de chegada" /></Campo>
              <div className="grid grid-cols-[1fr_80px_100px] gap-3">
                <Campo label="Quando"><select value={editar.gatilho} onChange={(e) => setEditar({ ...editar, gatilho: e.target.value as Modelo["gatilho"] })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">{Object.entries(GATILHOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
                <Campo label="Dias"><Input type="number" min={0} value={editar.dias} disabled={!["antes_entrada", "durante", "apos_saida"].includes(editar.gatilho)} onChange={(e) => setEditar({ ...editar, dias: Number(e.target.value) })} /></Campo>
                <Campo label="Hora"><Input type="time" value={editar.hora} onChange={(e) => setEditar({ ...editar, hora: e.target.value })} /></Campo>
              </div>
              <Campo label="Canais (nenhum marcado = todos)">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(CHANNELS).map(([k, c]) => {
                    const on = editar.canais.includes(k);
                    return <button key={k} type="button" onClick={() => setEditar({ ...editar, canais: on ? editar.canais.filter((x) => x !== k) : [...editar.canais, k] })} className={"rounded-full border px-3 py-1 text-xs " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{c.label}</button>;
                  })}
                </div>
              </Campo>
              <Campo label="Imóveis (nenhum marcado = todos)">
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {ims.map((i) => {
                    const on = editar.imoveis.includes(i.id);
                    return <button key={i.id} type="button" onClick={() => setEditar({ ...editar, imoveis: on ? editar.imoveis.filter((x) => x !== i.id) : [...editar.imoveis, i.id] })} className={"rounded-full border px-3 py-1 text-xs " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{i.short_name || i.name}</button>;
                  })}
                </div>
              </Campo>
              <Campo label="Texto">
                <Textarea rows={6} value={editar.texto} onChange={(e) => setEditar({ ...editar, texto: e.target.value })} />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {VARIAVEIS.map((v) => <button key={v} type="button" onClick={() => setEditar({ ...editar, texto: editar.texto + v })} className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:text-foreground">{v}</button>)}
                </div>
              </Campo>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEditar(null)}>Cancelar</Button><Button onClick={() => void salvar()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
