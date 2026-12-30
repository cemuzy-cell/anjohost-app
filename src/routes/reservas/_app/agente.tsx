import { locale } from "@/lib/i18n";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Bot, Check, ClipboardPlus, Copy, KeyRound, Loader2, MessageCircle, Pencil, Plus, Sparkles, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { channelInfo, db } from "@/modules/reservas/lib/db";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import { dataBR, imoveis, reservasEntre, whatsappLink } from "@/modules/reservas/lib/operacao";
import { AGENTE_PADRAO, TONS, fase, type AgenteCfg, type Conhecimento, type Resultado } from "@/modules/reservas/lib/agente";
import { statusIa, sugerirResposta } from "@/modules/reservas/lib/agente.functions";
import type { Imovel, Reserva } from "@/modules/reservas/lib/hospedagem";

export const Route = createFileRoute("/reservas/_app/agente")({
  head: () => ({ meta: [{ title: "Agente de IA · Reservas · Anjo Host" }] }),
  component: AgentePage,
});

const FASE: Record<ReturnType<typeof fase>, string> = {
  antes: "a chegar",
  chegada: "chega hoje",
  hospedado: "hospedado",
  saida: "sai hoje",
  depois: "já saiu",
  cancelada: "cancelada",
};

type Historico = {
  id: string;
  booking_id: string | null;
  listing_id: string | null;
  mensagem: string;
  sugestoes: string[];
  observacao: string | null;
  urgencia: Resultado["urgencia"] | null;
  sentimento: Resultado["sentimento"] | null;
  assunto: string | null;
  escolhida: number | null;
  avaliacao: "boa" | "ruim" | null;
  created_at: string;
};

function AgentePage() {
  const [provedor, setProvedor] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    statusIa()
      .then((s) => setProvedor(s.provedor))
      .catch(() => setProvedor(null));
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Agente de IA"
        descricao="Cole a mensagem do hóspede e o agente escreve três respostas com base na reserva, no guia do imóvel, nas regras e na sua base de conhecimento. Você revisa, copia e envia."
      />
      {provedor === null && (
        <div className="mb-5 flex gap-3 rounded-2xl border border-[#D3A85B]/50 bg-[#D3A85B]/10 p-4 text-sm">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#8a6420]" />
          <div>
            <p className="font-medium">Falta ligar a IA</p>
            <p className="mt-1 text-muted-foreground">
              Crie uma chave em console.anthropic.com (API Keys) e cadastre no Cloudflare: Workers &amp; Pages → anjohost-app → Settings → Variables and Secrets → Add → tipo Secret,
              nome <code className="rounded bg-secondary px-1">ANTHROPIC_API_KEY</code>. Enquanto isso, você já pode preencher a base de conhecimento e a configuração.
            </p>
          </div>
        </div>
      )}
      <Tabs defaultValue="responder">
        <TabsList className="mb-4">
          <TabsTrigger value="responder">Responder</TabsTrigger>
          <TabsTrigger value="conhecimento">Base de conhecimento</TabsTrigger>
          <TabsTrigger value="config">Configurar agente</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>
        <TabsContent value="responder"><Responder /></TabsContent>
        <TabsContent value="conhecimento"><BaseConhecimento /></TabsContent>
        <TabsContent value="config"><Configurar /></TabsContent>
        <TabsContent value="historico"><HistoricoAba /></TabsContent>
      </Tabs>
    </main>
  );
}

/* ----------------------------------------------------------------- Responder */

function Responder() {
  const hoje = todayKey();
  const [rs, setRs] = useState<Reserva[]>([]);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [busca, setBusca] = useState("");
  const [reservaId, setReservaId] = useState<string>("");
  const [imovelId, setImovelId] = useState<string>("");
  const [mensagem, setMensagem] = useState("");
  const [rascunho, setRascunho] = useState("");
  const [gerando, setGerando] = useState(false);
  const [res, setRes] = useState<(Resultado & { id: string | null }) | null>(null);
  const [textos, setTextos] = useState<string[]>([]);
  const [avaliado, setAvaliado] = useState<"boa" | "ruim" | null>(null);

  useEffect(() => {
    void Promise.all([reservasEntre(addDays(hoje, -7), addDays(hoje, 90)), imoveis()])
      .then(([r, i]) => {
        setRs(r);
        setIms(i);
      })
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao carregar reservas"));
  }, [hoje]);

  const nome = useMemo(() => new Map(ims.map((i) => [i.id, i.short_name || i.name])), [ims]);
  const reserva = rs.find((r) => r.id === reservaId) ?? null;
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const ordem = (r: Reserva) => ({ chegada: 0, hospedado: 1, saida: 2, antes: 3, depois: 4, cancelada: 5 })[fase(r, hoje)];
    return rs
      .filter((r) => !q || r.guest_name.toLowerCase().includes(q) || (nome.get(r.listing_id) ?? "").toLowerCase().includes(q) || (r.phone ?? "").includes(q))
      .sort((a, b) => ordem(a) - ordem(b) || a.check_in.localeCompare(b.check_in))
      .slice(0, 40);
  }, [rs, busca, nome, hoje]);

  async function gerar() {
    if (!mensagem.trim()) return void toast.error("Cole a mensagem do hóspede.");
    setGerando(true);
    setRes(null);
    setAvaliado(null);
    try {
      const r = await sugerirResposta({ data: { bookingId: reservaId || null, listingId: reservaId ? null : imovelId || null, mensagem, rascunho } });
      if (!r.ok) return void toast.error(r.error);
      setRes(r);
      setTextos(r.sugestoes);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar a resposta.");
    } finally {
      setGerando(false);
    }
  }

  async function usar(i: number) {
    void navigator.clipboard.writeText(textos[i] ?? "");
    toast.success("Resposta copiada");
    if (res?.id) await db.from("ia_respostas").update({ escolhida: i + 1 }).eq("id", res.id);
  }

  async function avaliar(v: "boa" | "ruim") {
    setAvaliado(v);
    if (res?.id) await db.from("ia_respostas").update({ avaliacao: v }).eq("id", res.id);
    toast.success(v === "boa" ? "Obrigado! Isso ajuda a acompanhar a qualidade." : "Anotado. Dica: registre a resposta certa na base de conhecimento.");
  }

  async function criarTarefa() {
    if (!res?.tarefa) return;
    const listing = reserva?.listing_id ?? (imovelId || null);
    const { error } = await db.from("op_tarefas").insert({
      listing_id: listing,
      booking_id: null,
      tipo: res.tarefa.tipo,
      titulo: res.tarefa.titulo,
      data: hoje,
      observacao: `Pedido do hóspede${reserva ? ` ${reserva.guest_name}` : ""}: ${mensagem.trim().slice(-300)}`,
    });
    if (error) toast.error(error.message);
    else toast.success("Tarefa criada em Tarefas");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
      <Cartao titulo="Para quem?">
        <div className="space-y-3 p-4">
          <Input placeholder="Buscar hóspede, imóvel ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <ul className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
            <li>
              <button
                onClick={() => setReservaId("")}
                className={"w-full rounded-xl px-3 py-2 text-left text-sm " + (!reservaId ? "bg-primary text-primary-foreground" : "hover:bg-secondary")}
              >
                Sem reserva (dúvida antes de reservar)
              </button>
            </li>
            {lista.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setReservaId(r.id)}
                  className={"w-full rounded-xl px-3 py-2 text-left text-sm " + (reservaId === r.id ? "bg-primary text-primary-foreground" : "hover:bg-secondary")}
                >
                  <span className="font-medium">{r.guest_name}</span>
                  <span className={"block text-xs " + (reservaId === r.id ? "text-primary-foreground/75" : "text-muted-foreground")}>
                    {nome.get(r.listing_id) ?? "—"} · {dataBR(r.check_in)}–{dataBR(r.check_out)} · {FASE[fase(r, hoje)]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!reservaId && (
            <div className="space-y-1.5">
              <Label className="text-[13px]">Imóvel de interesse (opcional)</Label>
              <select value={imovelId} onChange={(e) => setImovelId(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">
                <option value="">Nenhum</option>
                {ims.filter((i) => i.active).map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}
              </select>
            </div>
          )}
        </div>
      </Cartao>

      <div className="space-y-5">
        <Cartao titulo={reserva ? <>Mensagem de {reserva.guest_name} <span className={"ml-2 rounded-full px-2 py-0.5 align-middle text-[11px] font-normal " + channelInfo(reserva.channel).className}>{channelInfo(reserva.channel).label}</span></> : "Mensagem do hóspede"}>
          <div className="space-y-3 p-4">
            <Textarea rows={5} placeholder="Cole aqui a mensagem (ou a conversa inteira; a última mensagem é a que será respondida)" value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Tenho um rascunho para melhorar</summary>
              <Textarea className="mt-2" rows={3} value={rascunho} onChange={(e) => setRascunho(e.target.value)} placeholder="O que você pensou em responder" />
            </details>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void gerar()} disabled={gerando} className="gap-1.5">
                {gerando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {res ? "Gerar de novo" : "Gerar respostas"}
              </Button>
              {res && <Button variant="ghost" onClick={() => { setMensagem(""); setRascunho(""); setRes(null); }}>Nova mensagem</Button>}
            </div>
          </div>
        </Cartao>

        {res && (
          <>
            {(res.urgencia === "alta" || res.observacao || res.tarefa) && (
              <div className={"space-y-2 rounded-2xl border p-4 text-sm " + (res.urgencia === "alta" ? "border-destructive/40 bg-destructive/5" : "border-border bg-secondary/40")}>
                {res.urgencia === "alta" && <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" /> Atenção: mensagem urgente{res.assunto ? ` · ${res.assunto}` : ""}</p>}
                {res.observacao && <p><span className="font-medium">Para a equipe:</span> {res.observacao}</p>}
                {res.tarefa && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Tarefa sugerida: <b>{res.tarefa.titulo}</b></span>
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void criarTarefa()}><ClipboardPlus className="h-4 w-4" /> Criar tarefa</Button>
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {res.assunto && <span className="rounded-full bg-secondary px-2 py-0.5">{res.assunto}</span>}
              <span className={"rounded-full px-2 py-0.5 " + (res.sentimento === "negativo" ? "bg-destructive/10 text-destructive" : res.sentimento === "positivo" ? "bg-[#2F8F5B]/12 text-[#2F8F5B]" : "bg-secondary")}>
                Hóspede {res.sentimento === "negativo" ? "insatisfeito" : res.sentimento === "positivo" ? "satisfeito" : "neutro"}
              </span>
              <span className="ml-auto flex items-center gap-1">
                As respostas ajudaram?
                <Button size="icon" variant={avaliado === "boa" ? "default" : "ghost"} className="h-7 w-7" onClick={() => void avaliar("boa")}><ThumbsUp className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant={avaliado === "ruim" ? "default" : "ghost"} className="h-7 w-7" onClick={() => void avaliar("ruim")}><ThumbsDown className="h-3.5 w-3.5" /></Button>
              </span>
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
              {textos.map((t, i) => {
                const wa = whatsappLink(reserva?.phone, t);
                return (
                  <Cartao key={i} titulo={["Curta", "Completa", "Alternativa"][i] ?? `Opção ${i + 1}`}>
                    <div className="space-y-3 p-4">
                      <Textarea rows={8} value={t} onChange={(e) => setTextos(textos.map((x, j) => (j === i ? e.target.value : x)))} />
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" className="gap-1.5" onClick={() => void usar(i)}><Copy className="h-4 w-4" /> Copiar</Button>
                        {wa && (
                          <Button size="sm" variant="outline" className="gap-1.5" asChild>
                            <a href={wa} target="_blank" rel="noreferrer" onClick={() => res.id && void db.from("ia_respostas").update({ escolhida: i + 1 }).eq("id", res.id)}><MessageCircle className="h-4 w-4" /> WhatsApp</a>
                          </Button>
                        )}
                      </div>
                    </div>
                  </Cartao>
                );
              })}
            </div>
          </>
        )}
        {!res && !gerando && (
          <div className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            <p className="flex items-center gap-2 font-medium text-foreground"><Bot className="h-4 w-4" /> Como o agente decide</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Usa só o que está cadastrado: reserva, guia do imóvel, política de cancelamento, extras e base de conhecimento.</li>
              <li>Instruções de acesso só aparecem do dia da entrada até a saída.</li>
              <li>Quando falta informação, diz que vai verificar e avisa a equipe do que confirmar.</li>
              <li>Problemas relatados viram sugestão de tarefa; mensagens urgentes ganham alerta.</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------- Base de conhecimento */

function BaseConhecimento() {
  const [itens, setItens] = useState<Conhecimento[] | null>(null);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [editar, setEditar] = useState<(Omit<Conhecimento, "id"> & { id?: string }) | null>(null);
  const carregar = useCallback(async () => {
    const [{ data, error }, i] = await Promise.all([db.from("ia_conhecimento").select("id,listing_id,pergunta,resposta,ativo").order("created_at"), imoveis()]);
    if (error) toast.error(error.message);
    setItens((data ?? []) as Conhecimento[]);
    setIms(i);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  const nome = new Map(ims.map((i) => [i.id, i.short_name || i.name]));

  async function salvar() {
    if (!editar || !editar.pergunta.trim() || !editar.resposta.trim()) return void toast.error("Preencha a pergunta e a resposta.");
    const { id, ...d } = editar;
    const { error } = id ? await db.from("ia_conhecimento").update(d).eq("id", id) : await db.from("ia_conhecimento").insert(d);
    if (error) return void toast.error(error.message);
    setEditar(null);
    void carregar();
  }

  const SUGESTOES = [
    ["Posso fazer check-in antes do horário?", "Depende da limpeza do dia. Confirmamos na véspera; se estiver pronto, liberamos sem custo."],
    ["Tem estacionamento?", "Não temos vaga no prédio. Há estacionamento rotativo a 2 quarteirões."],
    ["Posso levar animal de estimação?", "Não aceitamos animais."],
  ];

  return (
    <Cartao
      titulo="Base de conhecimento"
      acao={<Button size="sm" className="gap-1.5" onClick={() => setEditar({ listing_id: null, pergunta: "", resposta: "", ativo: true })}><Plus className="h-4 w-4" /> Nova</Button>}
    >
      <p className="border-b border-border px-5 py-3 text-sm text-muted-foreground">
        Perguntas frequentes e as respostas que a sua equipe dá. O agente usa estas respostas como fonte confiável. Deixe o imóvel vazio para valer para todos.
      </p>
      {itens === null ? (
        <Vazio>Carregando…</Vazio>
      ) : !itens.length ? (
        <div className="space-y-3 px-5 py-6 text-sm">
          <p className="text-muted-foreground">Nada cadastrado ainda. Exemplos para começar (ajuste à sua realidade):</p>
          {SUGESTOES.map(([p, r]) => (
            <button key={p} onClick={() => setEditar({ listing_id: null, pergunta: p!, resposta: r!, ativo: true })} className="block w-full rounded-xl border border-dashed border-border px-4 py-2 text-left hover:bg-secondary">
              <span className="font-medium">{p}</span>
              <span className="block text-muted-foreground">{r}</span>
            </button>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {itens.map((k) => (
            <li key={k.id} className="flex items-start gap-3 px-5 py-3">
              <div className={"flex-1 text-sm " + (k.ativo ? "" : "opacity-50")}>
                <p className="font-medium">{k.pergunta}</p>
                <p className="mt-0.5 text-muted-foreground">{k.resposta}</p>
                <p className="mt-1 text-xs text-muted-foreground">{k.listing_id ? nome.get(k.listing_id) ?? "Imóvel" : "Todos os imóveis"}</p>
              </div>
              <SwitchSalvar valor={k.ativo} onSalvar={async (v) => { const { error } = await db.from("ia_conhecimento").update({ ativo: v }).eq("id", k.id); if (error) throw new Error(error.message); void carregar(); }} />
              <Button size="icon" variant="ghost" onClick={() => setEditar(k)}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" onClick={async () => { await db.from("ia_conhecimento").delete().eq("id", k.id); void carregar(); }}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{editar?.id ? "Editar" : "Nova"} resposta</DialogTitle></DialogHeader>
          {editar && (
            <div className="space-y-3">
              <div className="space-y-1.5"><Label className="text-[13px]">Imóvel</Label>
                <select value={editar.listing_id ?? ""} onChange={(e) => setEditar({ ...editar, listing_id: e.target.value || null })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">
                  <option value="">Todos os imóveis</option>
                  {ims.map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}
                </select>
              </div>
              <div className="space-y-1.5"><Label className="text-[13px]">Pergunta ou situação</Label><Input value={editar.pergunta} onChange={(e) => setEditar({ ...editar, pergunta: e.target.value })} /></div>
              <div className="space-y-1.5"><Label className="text-[13px]">Resposta da equipe</Label><Textarea rows={4} value={editar.resposta} onChange={(e) => setEditar({ ...editar, resposta: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEditar(null)}>Cancelar</Button><Button onClick={() => void salvar()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Cartao>
  );
}

/* ------------------------------------------------------------------ Configurar */

function Configurar() {
  const [cfg, setCfg] = useState<(AgenteCfg & { id?: string | undefined }) | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    void db.from("ia_agente").select("*").maybeSingle().then(({ data }: { data: (AgenteCfg & { id: string }) | null }) => setCfg(data ?? { ...AGENTE_PADRAO }));
  }, []);
  if (!cfg) return <Vazio>Carregando…</Vazio>;

  async function salvar() {
    if (!cfg) return;
    setSalvando(true);
    const { id, ...d } = cfg;
    const dados = { nome: d.nome || "Anjo", tom: d.tom, assinatura: d.assinatura || null, instrucoes: d.instrucoes || null, liberar_acesso_no_dia: d.liberar_acesso_no_dia, updated_at: new Date().toISOString() };
    const { data, error } = id ? await db.from("ia_agente").update(dados).eq("id", id).select("id").maybeSingle() : await db.from("ia_agente").insert(dados).select("id").maybeSingle();
    setSalvando(false);
    if (error) return void toast.error(error.message);
    setCfg({ ...cfg, id: (data as { id: string } | null)?.id ?? id });
    toast.success("Agente salvo");
  }

  return (
    <Cartao titulo="Como o agente fala">
      <div className="grid gap-4 p-5 md:grid-cols-2">
        <div className="space-y-1.5"><Label className="text-[13px]">Nome do agente</Label><Input value={cfg.nome} onChange={(e) => setCfg({ ...cfg, nome: e.target.value })} /></div>
        <div className="space-y-1.5"><Label className="text-[13px]">Assinatura (opcional)</Label><Input placeholder="Ex.: Equipe Anjo Host" value={cfg.assinatura ?? ""} onChange={(e) => setCfg({ ...cfg, assinatura: e.target.value })} /></div>
        <div className="space-y-1.5 md:col-span-2">
          <Label className="text-[13px]">Tom</Label>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TONS) as AgenteCfg["tom"][]).map((t) => (
              <button key={t} onClick={() => setCfg({ ...cfg, tom: t })} className={"rounded-lg border px-3 py-1.5 text-sm " + (cfg.tom === t ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary")}>
                {cfg.tom === t && <Check className="mr-1 inline h-3.5 w-3.5" />}{TONS[t]}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5 md:col-span-2">
          <Label className="text-[13px]">Orientações para o agente</Label>
          <Textarea rows={5} placeholder="Ex.: Sempre ofereça o serviço de transfer do aeroporto. Não aceitamos festas. Late checkout até 14h por R$ 80, sujeito a confirmação." value={cfg.instrucoes ?? ""} onChange={(e) => setCfg({ ...cfg, instrucoes: e.target.value })} />
        </div>
        <label className="flex items-center gap-3 text-sm md:col-span-2">
          <Switch checked={cfg.liberar_acesso_no_dia} onCheckedChange={(v) => setCfg({ ...cfg, liberar_acesso_no_dia: v })} />
          Permitir que o agente inclua as instruções de acesso do guia (senha, cofre) do dia da entrada até a saída
        </label>
        <div className="md:col-span-2"><Button onClick={() => void salvar()} disabled={salvando}>{salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Salvar</Button></div>
      </div>
    </Cartao>
  );
}

/* ------------------------------------------------------------------- Historico */

function HistoricoAba() {
  const [itens, setItens] = useState<Historico[] | null>(null);
  useEffect(() => {
    void db
      .from("ia_respostas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data, error }: { data: Historico[] | null; error: { message: string } | null }) => {
        if (error) toast.error(error.message);
        setItens(data ?? []);
      });
  }, []);
  if (itens === null) return <Vazio>Carregando…</Vazio>;
  const boas = itens.filter((i) => i.avaliacao === "boa").length;
  const ruins = itens.filter((i) => i.avaliacao === "ruim").length;
  const usadas = itens.filter((i) => i.escolhida).length;
  const urgentes = itens.filter((i) => i.urgencia === "alta").length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Respostas geradas", itens.length], ["Usadas", usadas], ["Aprovadas / reprovadas", `${boas} / ${ruins}`], ["Urgentes", urgentes]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="mt-1 font-display text-2xl font-semibold">{v}</p></div>
        ))}
      </div>
      <Cartao titulo="Últimas 100">
        {!itens.length ? <Vazio>Nenhuma resposta gerada ainda.</Vazio> : (
          <ul className="divide-y divide-border">
            {itens.map((h) => (
              <li key={h.id} className="px-5 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{new Date(h.created_at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}</span>
                  {h.assunto && <span className="rounded-full bg-secondary px-2 py-0.5">{h.assunto}</span>}
                  {h.urgencia === "alta" && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">urgente</span>}
                  {h.avaliacao && <span>{h.avaliacao === "boa" ? "👍" : "👎"}</span>}
                  {h.escolhida && <span>usou a opção {h.escolhida}</span>}
                </div>
                <p className="mt-1 line-clamp-2"><span className="text-muted-foreground">Hóspede:</span> {h.mensagem}</p>
                {h.escolhida && h.sugestoes[h.escolhida - 1] && <p className="mt-1 line-clamp-2"><span className="text-muted-foreground">Resposta:</span> {h.sugestoes[h.escolhida - 1]}</p>}
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}
