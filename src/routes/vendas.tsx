import { locale } from "@/lib/i18n";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bot, Check, Hand, Loader2, Send, Settings2, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Painel, Vazio } from "@/components/Painel";
import { carregarAcesso, sb } from "@/lib/access";
import type { WaConfig, WaConversa } from "@/modules/crm/lib/whatsapp";
import { responderComoEquipe, statusWa } from "@/modules/crm/lib/whatsapp.functions";

export const Route = createFileRoute("/vendas")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/vendas" } });
    const a = await carregarAcesso();
    if (!a.master) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "WhatsApp de vendas · Anjo Host" }] }),
  component: VendasPage,
});

type Msg = { id: string; autor: "cliente" | "agente" | "humano"; tipo: string; texto: string | null; created_at: string };
type Status = { numero: boolean; token: boolean; segredo: boolean; verificacao: boolean; ia: boolean; webhook: string };

const ETAPA: Record<WaConversa["etapa"], string> = { novo: "Novo", qualificado: "Qualificado", proposta: "Proposta", cliente: "Cliente", perdido: "Perdido" };
const PLANO: Record<string, string> = { essencial: "Essencial", operacao: "Operação", sob_medida: "Sob medida" };
const hora = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function VendasPage() {
  const [cfg, setCfg] = useState<WaConfig | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [lista, setLista] = useState<WaConversa[]>([]);
  const [sel, setSel] = useState<WaConversa | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [config, setConfig] = useState(false);
  const [filtro, setFiltro] = useState<"todas" | "humano">("todas");
  const fim = useRef<HTMLDivElement>(null);

  const carregar = useCallback(async () => {
    const [{ data: c }, { data: l }] = await Promise.all([
      sb.from("wa_config").select("*").eq("id", 1).maybeSingle(),
      sb.from("wa_conversas").select("*").order("ultima_msg_em", { ascending: false }).limit(300),
    ]);
    if (c) setCfg(c as WaConfig);
    setLista((l ?? []) as WaConversa[]);
  }, []);

  const abrir = useCallback(async (c: WaConversa) => {
    setSel(c);
    const { data } = await sb.from("wa_mensagens").select("id,autor,tipo,texto,created_at").eq("conversa_id", c.id).order("created_at").limit(500);
    setMsgs((data ?? []) as Msg[]);
    setTimeout(() => fim.current?.scrollIntoView({ block: "end" }), 50);
  }, []);

  useEffect(() => {
    void carregar();
    statusWa()
      .then(setStatus)
      .catch(() => setStatus(null));
    const t = setInterval(() => void carregar(), 15000);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    if (!sel) return;
    const atual = lista.find((c) => c.id === sel.id);
    if (atual && atual.ultima_msg_em !== sel.ultima_msg_em) void abrir(atual);
  }, [lista, sel, abrir]);

  const visiveis = filtro === "humano" ? lista.filter((c) => c.precisa_humano) : lista;
  const pendentes = lista.filter((c) => c.precisa_humano).length;
  const conectado = !!status && status.numero && status.token && status.segredo && status.verificacao;

  async function mudar(c: WaConversa, campos: Partial<WaConversa>) {
    const { error } = await sb.from("wa_conversas").update(campos).eq("id", c.id);
    if (error) return void toast.error(error.message);
    const novo = { ...c, ...campos };
    setSel(novo);
    setLista((l) => l.map((x) => (x.id === c.id ? novo : x)));
  }

  async function enviar() {
    if (!sel || !texto.trim()) return;
    setEnviando(true);
    try {
      const r = await responderComoEquipe({ data: { conversaId: sel.id, texto } });
      if (!r.ok) return void toast.error(r.error);
      setTexto("");
      await carregar();
      await abrir({ ...sel, precisa_humano: false });
    } finally {
      setEnviando(false);
    }
  }

  async function ligar(ativo: boolean) {
    const { error } = await sb.from("wa_config").update({ ativo, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error(error.message);
    setCfg((c) => (c ? { ...c, ativo } : c));
    toast.success(ativo ? "Agente ligado: ele responde os novos contatos" : "Agente desligado");
  }

  return (
    <Painel
      titulo="WhatsApp de vendas"
      subtitulo="O agente responde quem chama no WhatsApp da Anjo Host, explica os planos, qualifica o interessado e passa para você quando precisa."
      acoes={
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <SwitchSalvar avisar={false} valor={!!cfg?.ativo} onSalvar={(v) => ligar(v)} disabled={!cfg} rotulo={(v) => <>Agente {v ? "ligado" : "desligado"}</>} />
          </label>
          <Button variant="outline" onClick={() => setConfig(true)}>
            <Settings2 className="mr-1.5 h-4 w-4" /> Configurar
          </Button>
        </div>
      }
    >
      {status && !conectado && (
        <div className="mb-5 rounded-2xl border border-[#D3A85B]/50 bg-[#D3A85B]/10 p-4 text-sm">
          <p className="font-medium">WhatsApp ainda não conectado</p>
          <p className="mt-1 text-[#6A6259]">
            Faltam no Cloudflare:{" "}
            {[!status.numero && "WA_PHONE_NUMBER_ID", !status.token && "WA_TOKEN", !status.segredo && "WA_APP_SECRET", !status.verificacao && "WA_VERIFY_TOKEN"].filter(Boolean).join(", ")}. Endereço do webhook para
            cadastrar na Meta: <code className="rounded bg-white px-1">{status.webhook}</code>
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <section className="rounded-2xl border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="font-display text-lg font-semibold">Conversas</h2>
            <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={filtro} onChange={(e) => setFiltro(e.target.value as "todas" | "humano")}>
              <option value="todas">Todas ({lista.length})</option>
              <option value="humano">Precisam de você ({pendentes})</option>
            </select>
          </div>
          {!visiveis.length ? (
            <Vazio>Nenhuma conversa ainda.</Vazio>
          ) : (
            <ul className="max-h-[620px] divide-y divide-[#EFE8DD] overflow-y-auto">
              {visiveis.map((c) => (
                <li key={c.id}>
                  <button onClick={() => void abrir(c)} className={"w-full px-4 py-3 text-left text-sm " + (sel?.id === c.id ? "bg-[#F4EFE7]" : "hover:bg-[#FAF7F2]")}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{c.nome || `+${c.telefone}`}</span>
                      <span className="shrink-0 text-[11px] text-[#6A6259]">{hora(c.ultima_msg_em)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6A6259]">
                      {c.precisa_humano && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800">PRECISA DE VOCÊ</span>}
                      {c.estado === "agente" ? <Bot className="h-3 w-3" /> : <UserRound className="h-3 w-3" />}
                      {ETAPA[c.etapa]}
                      {c.imoveis ? ` · ${c.imoveis} imóveis` : ""}
                      {c.plano_sugerido ? ` · ${PLANO[c.plano_sugerido] ?? c.plano_sugerido}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!sel ? (
          <section className="rounded-2xl border border-border bg-white">
            <Vazio>Escolha uma conversa.</Vazio>
          </section>
        ) : (
          <section className="flex flex-col rounded-2xl border border-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
              <div>
                <h2 className="font-display text-lg font-semibold">{sel.nome || `+${sel.telefone}`}</h2>
                <p className="text-xs text-[#6A6259]">
                  +{sel.telefone}
                  {sel.cidade ? ` · ${sel.cidade}` : ""}
                  {sel.canais ? ` · ${sel.canais}` : ""}
                  {sel.sistema_atual ? ` · usa ${sel.sistema_atual}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SelectSalvar className="h-8 rounded-md border border-input bg-background px-2 text-xs" valor={sel.etapa} onSalvar={(v) => mudar(sel, { etapa: v as WaConversa["etapa"] })}>
                  {Object.entries(ETAPA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </SelectSalvar>
                {sel.estado === "agente" ? (
                  <Button size="sm" variant="outline" onClick={() => void mudar(sel, { estado: "humano" })}>
                    <Hand className="mr-1 h-3.5 w-3.5" /> Assumir
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => void mudar(sel, { estado: "agente", precisa_humano: false, humano_em: null })}>
                    <Bot className="mr-1 h-3.5 w-3.5" /> Devolver ao agente
                  </Button>
                )}
                {sel.precisa_humano && (
                  <Button size="sm" variant="ghost" onClick={() => void mudar(sel, { precisa_humano: false })}>
                    <Check className="mr-1 h-3.5 w-3.5" /> Resolvido
                  </Button>
                )}
              </div>
            </div>
            {(sel.resumo || sel.motivo_humano) && (
              <div className="border-b border-border bg-[#FAF7F2] px-5 py-2 text-xs text-[#6A6259]">
                {sel.resumo}
                {sel.precisa_humano && sel.motivo_humano ? <span className="block font-medium text-red-800">Por que precisa de você: {sel.motivo_humano}</span> : null}
              </div>
            )}
            <div className="max-h-[480px] flex-1 space-y-2 overflow-y-auto bg-background p-4">
              {msgs.map((m) => (
                <div key={m.id} className={"flex " + (m.autor === "cliente" ? "justify-start" : "justify-end")}>
                  <div className={"max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm " + (m.autor === "cliente" ? "bg-white" : m.autor === "agente" ? "bg-[#DCEBE4]" : "bg-[#E8DFF5]")}>
                    <p className="whitespace-pre-wrap">{m.texto || (m.tipo === "audio" ? "🎤 áudio" : m.tipo === "image" ? "📷 foto" : `[${m.tipo}]`)}</p>
                    <p className="mt-1 text-right text-[10px] text-[#6A6259]">
                      {m.autor === "agente" ? "agente · " : m.autor === "humano" ? "equipe · " : ""}
                      {hora(m.created_at)}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={fim} />
            </div>
            <div className="flex gap-2 border-t border-border p-3">
              <Textarea
                rows={2}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Responder como equipe (o agente pausa nesta conversa)"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void enviar();
                  }
                }}
              />
              <Button onClick={() => void enviar()} disabled={enviando || !texto.trim() || !conectado}>
                {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </section>
        )}
      </div>

      {config && cfg && <ConfigDialog cfg={cfg} onClose={() => setConfig(false)} onSaved={(c) => setCfg(c)} />}
    </Painel>
  );
}

function ConfigDialog({ cfg, onClose, onSaved }: { cfg: WaConfig; onClose: () => void; onSaved: (c: WaConfig) => void }) {
  const [f, setF] = useState(cfg);
  const [salvando, setSalvando] = useState(false);
  const set = <K extends keyof WaConfig>(k: K, v: WaConfig[K]) => setF((x) => ({ ...x, [k]: v }));
  const valido = useMemo(() => f.nome_agente.trim().length > 0 && f.pausa_horas >= 1, [f]);

  async function salvar() {
    setSalvando(true);
    const { error } = await sb
      .from("wa_config")
      .update({
        nome_agente: f.nome_agente.trim(),
        instrucoes: f.instrucoes?.trim() || null,
        link_essencial: f.link_essencial?.trim() || null,
        link_operacao: f.link_operacao?.trim() || null,
        pausa_horas: f.pausa_horas,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    setSalvando(false);
    if (error) return void toast.error(error.message);
    onSaved(f);
    toast.success("Configuração salva");
    onClose();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Configurar agente de vendas</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Nome do agente</Label>
            <Input value={f.nome_agente} onChange={(e) => set("nome_agente", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Link do Hotmart — Essencial</Label>
            <Input value={f.link_essencial ?? ""} onChange={(e) => set("link_essencial", e.target.value)} placeholder="https://pay.hotmart.com/..." />
          </div>
          <div className="space-y-1.5">
            <Label>Link do Hotmart — Operação</Label>
            <Input value={f.link_operacao ?? ""} onChange={(e) => set("link_operacao", e.target.value)} placeholder="https://pay.hotmart.com/..." />
          </div>
          <div className="space-y-1.5">
            <Label>Depois que você responde, o agente espera (horas)</Label>
            <Input type="number" min={1} max={168} value={f.pausa_horas} onChange={(e) => set("pausa_horas", Math.max(1, Math.min(168, Number(e.target.value) || 1)))} />
          </div>
          <div className="space-y-1.5">
            <Label>Orientações extras</Label>
            <Textarea rows={4} value={f.instrucoes ?? ""} onChange={(e) => set("instrucoes", e.target.value)} placeholder="Ex.: em janeiro, ofereça a call de diagnóstico gratuita; atendimento humano de seg a sex, 9h às 18h." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            <X className="mr-1 h-4 w-4" /> Cancelar
          </Button>
          <Button onClick={() => void salvar()} disabled={!valido || salvando}>
            {salvando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
