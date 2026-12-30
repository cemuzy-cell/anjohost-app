import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, MessageCircle, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Painel, Vazio } from "@/components/Painel";
import { carregarAcesso, sb } from "@/lib/access";
import { ETAPAS, ORIGENS, brl, contratoHtml, planoPorUnidades, precos, type Lead } from "@/modules/vendas/vendas";

export const Route = createFileRoute("/crm-vendas")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/crm-vendas" } });
    const a = await carregarAcesso();
    if (!a.master) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "CRM de vendas · Anjo Host" }] }),
  component: CrmVendas,
});

const PLANO_LABEL: Record<string, string> = { essencial: "Essencial", operacao: "Operação", sob_medida: "Sob medida" };
const campo = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const NOVO: Partial<Lead> = { nome: "", etapa: "novo", manutencao: "padrao", pagamento: "pix", desconto_extra_pct: 0, origem: "WhatsApp" };

function quando(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
const atrasado = (iso: string | null) => !!iso && new Date(iso).getTime() < Date.now();
const waLink = (n: string | null) => (n ? `https://wa.me/${n.replace(/\D/g, "")}` : null);

function CrmVendas() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<Partial<Lead> | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [nota, setNota] = useState("");
  const [verPerdidos, setVerPerdidos] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await sb.from("ah_vendas").select("*").order("updated_at", { ascending: false });
    if (error) return void toast.error(error.message);
    setLeads(((data ?? []) as Lead[]).map((l) => ({ ...l, desconto_extra_pct: Number(l.desconto_extra_pct) || 0 })));
  }, []);
  useEffect(() => void carregar(), [carregar]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (leads ?? []).filter((l) => !q || [l.nome, l.empresa, l.whatsapp, l.email, l.cidade, l.notas].join(" ").toLowerCase().includes(q));
  }, [leads, busca]);

  const colunas = ETAPAS.filter((e) => verPerdidos || e.id !== "perdido");
  const pipeline = filtrados.filter((l) => !["cliente", "perdido"].includes(l.etapa));
  const valorPipeline = pipeline.reduce((t, l) => t + (precos(l).primeiroAno ?? 0), 0);
  const clientes = filtrados.filter((l) => l.etapa === "cliente");
  const hoje = new Date().toISOString().slice(0, 10);
  const pendentesHoje = pipeline.filter((l) => l.proximo_em && l.proximo_em.slice(0, 10) <= hoje).length;

  async function salvar(extra?: Partial<Lead>) {
    if (!aberto) return;
    const l = { ...aberto, ...extra };
    if (!l.nome?.trim()) return void toast.error("Informe o nome.");
    setSalvando(true);
    try {
      const payload = {
        nome: l.nome.trim(), empresa: l.empresa || null, documento: l.documento || null, email: l.email || null,
        whatsapp: l.whatsapp || null, cidade: l.cidade || null, endereco: l.endereco || null, imoveis: l.imoveis || null,
        unidades: l.unidades ? Number(l.unidades) : null, plano: l.plano || planoPorUnidades(l.unidades ? Number(l.unidades) : null),
        canais: l.canais || null, manutencao: l.manutencao ?? "padrao", adicionais: l.adicionais || null,
        pagamento: l.pagamento ?? "pix", vencimento: l.vencimento ? Number(l.vencimento) : null, inicio: l.inicio || null,
        origem: l.origem || null, etapa: l.etapa ?? "novo", proximo_passo: l.proximo_passo || null,
        proximo_em: l.proximo_em ? new Date(l.proximo_em).toISOString() : null,
        desconto_extra_pct: Number(l.desconto_extra_pct) || 0,
        anuidade_manual: l.anuidade_manual === null || l.anuidade_manual === undefined || (l.anuidade_manual as unknown) === "" ? null : Number(l.anuidade_manual),
        manutencao_manual: l.manutencao_manual === null || l.manutencao_manual === undefined || (l.manutencao_manual as unknown) === "" ? null : Number(l.manutencao_manual),
        notas: l.notas || null,
        updated_at: new Date().toISOString(),
      };
      const r = l.id ? await sb.from("ah_vendas").update(payload).eq("id", l.id).select("*").single() : await sb.from("ah_vendas").insert(payload).select("*").single();
      if (r.error) throw new Error(r.error.message);
      setAberto(r.data as Lead);
      toast.success("Salvo");
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  function addNota() {
    if (!nota.trim() || !aberto) return;
    const carimbo = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const notas = `${carimbo} — ${nota.trim()}${aberto.notas ? `\n${aberto.notas}` : ""}`;
    setNota("");
    void salvar({ notas });
  }

  function gerarContrato() {
    if (!aberto?.id) return void toast.error("Salve o lead antes de gerar o contrato.");
    try {
      const html = contratoHtml({ ...(aberto as Lead), unidades: aberto.unidades ? Number(aberto.unidades) : null, desconto_extra_pct: Number(aberto.desconto_extra_pct) || 0 });
      const w = window.open("", "_blank");
      if (!w) return void toast.error("Libere as janelas pop-up para abrir o contrato.");
      w.document.open();
      w.document.write(html);
      w.document.close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar");
    }
  }

  const set = (k: keyof Lead, v: unknown) => setAberto((a) => (a ? { ...a, [k]: v } : a));
  const p = aberto ? precos({ plano: (aberto.plano as Lead["plano"]) ?? null, unidades: aberto.unidades ? Number(aberto.unidades) : null, manutencao: aberto.manutencao ?? "padrao", desconto_extra_pct: Number(aberto.desconto_extra_pct) || 0, anuidade_manual: (aberto.anuidade_manual as unknown) === "" ? null : aberto.anuidade_manual ?? null, manutencao_manual: (aberto.manutencao_manual as unknown) === "" ? null : aberto.manutencao_manual ?? null }) : null;

  return (
    <Painel
      titulo="CRM de vendas"
      subtitulo="Leads da Anjo Host do primeiro contato ao contrato. Preços oficiais calculados pelo número de unidades."
      acoes={<Button className="gap-1.5" onClick={() => setAberto({ ...NOVO })}><Plus className="h-4 w-4" /> Novo lead</Button>}
    >
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Em negociação", String(pipeline.length)],
          ["Valor do 1º ano em negociação", brl(valorPipeline)],
          ["Clientes", String(clientes.length)],
          ["Próximos passos para hoje", String(pendentesHoje)],
        ].map(([r, v]) => (
          <div key={r} className="rounded-2xl border border-[#E4DCCF] bg-white px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-[#6A6259]">{r}</p>
            <p className="mt-1 font-display text-2xl font-semibold text-[#1A201E]">{v}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-[#6A6259]" />
          <Input className="bg-white pl-8" placeholder="Buscar por nome, empresa, WhatsApp, cidade…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-[#4A4540]"><input type="checkbox" checked={verPerdidos} onChange={(e) => setVerPerdidos(e.target.checked)} /> Mostrar perdidos</label>
      </div>

      {leads === null ? (
        <Loader2 className="h-6 w-6 animate-spin text-[#1E3D3A]" />
      ) : !leads.length ? (
        <Vazio>Nenhum lead ainda. Use "Novo lead".</Vazio>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {colunas.map((c) => {
            const itens = filtrados.filter((l) => l.etapa === c.id).sort((a, b) => (a.proximo_em ?? "9").localeCompare(b.proximo_em ?? "9"));
            return (
              <div key={c.id} className="w-64 shrink-0 rounded-2xl border border-[#E4DCCF] bg-[#FAF7F2] p-2">
                <p className="px-2 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-[#1E3D3A]">{c.label} <span className="text-[#6A6259]">· {itens.length}</span></p>
                <div className="space-y-2">
                  {itens.map((l) => {
                    const pr = precos(l);
                    return (
                      <button key={l.id} onClick={() => setAberto(l)} className="w-full rounded-xl border border-[#E4DCCF] bg-white p-3 text-left shadow-sm hover:border-[#1E3D3A]/40">
                        <p className="text-sm font-semibold text-[#1A201E]">{l.empresa || l.nome}</p>
                        {l.empresa && <p className="text-xs text-[#6A6259]">{l.nome}</p>}
                        <p className="mt-1 text-xs text-[#4A4540]">
                          {l.unidades ? `${l.unidades} un. · ` : ""}{pr.plano ? PLANO_LABEL[pr.plano] : "Plano a definir"}{l.cidade ? ` · ${l.cidade}` : ""}
                        </p>
                        {l.proximo_passo && (
                          <p className={"mt-1.5 text-xs " + (atrasado(l.proximo_em) ? "font-medium text-[#B23A2B]" : "text-[#1E3D3A]")}>
                            {l.proximo_em ? `${quando(l.proximo_em)} · ` : ""}{l.proximo_passo}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!aberto} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{aberto?.id ? aberto.empresa || aberto.nome : "Novo lead"}</DialogTitle></DialogHeader>
          {aberto && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-1.5">
                {ETAPAS.map((e) => (
                  <button key={e.id} type="button" onClick={() => set("etapa", e.id)} className={"rounded-full border px-3 py-1 text-xs font-medium " + (aberto.etapa === e.id ? "border-[#1E3D3A] bg-[#1E3D3A] text-white" : "border-[#D8CFC2] bg-white text-[#6A6259]")}>{e.label}</button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Nome</Label><Input value={aberto.nome ?? ""} onChange={(e) => set("nome", e.target.value)} /></div>
                <div><Label>Empresa</Label><Input value={aberto.empresa ?? ""} onChange={(e) => set("empresa", e.target.value)} /></div>
                <div><Label>WhatsApp</Label><Input value={aberto.whatsapp ?? ""} placeholder="+55 11 9…" onChange={(e) => set("whatsapp", e.target.value)} /></div>
                <div><Label>E-mail</Label><Input value={aberto.email ?? ""} onChange={(e) => set("email", e.target.value)} /></div>
                <div><Label>Cidade</Label><Input value={aberto.cidade ?? ""} onChange={(e) => set("cidade", e.target.value)} /></div>
                <div><Label>Origem</Label>
                  <select className={campo} value={aberto.origem ?? ""} onChange={(e) => set("origem", e.target.value)}>
                    <option value="">—</option>{ORIGENS.map((o) => <option key={o}>{o}</option>)}
                  </select>
                </div>
                <div><Label>Próximo passo</Label><Input value={aberto.proximo_passo ?? ""} placeholder="Ex.: ligação, enviar contrato" onChange={(e) => set("proximo_passo", e.target.value)} /></div>
                <div><Label>Quando</Label><Input type="datetime-local" value={aberto.proximo_em ? new Date(new Date(aberto.proximo_em).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""} onChange={(e) => set("proximo_em", e.target.value || null)} /></div>
              </div>

              <div className="rounded-xl border border-[#E4DCCF] bg-[#FAF7F2] p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#1E3D3A]">Proposta</p>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div><Label>Unidades</Label><Input type="number" min={1} value={aberto.unidades ?? ""} onChange={(e) => set("unidades", e.target.value ? Number(e.target.value) : null)} /></div>
                  <div><Label>Plano</Label>
                    <select className={campo} value={aberto.plano ?? ""} onChange={(e) => set("plano", e.target.value || null)}>
                      <option value="">Pelas unidades</option><option value="essencial">Essencial</option><option value="operacao">Operação</option><option value="sob_medida">Sob medida</option>
                    </select>
                  </div>
                  <div><Label>Manutenção</Label>
                    <select className={campo} value={aberto.manutencao ?? "padrao"} onChange={(e) => set("manutencao", e.target.value)}>
                      <option value="padrao">Padrão</option><option value="completa">Completa</option>
                    </select>
                  </div>
                  <div><Label>Desconto extra 1º ano (%)</Label><Input type="number" min={0} max={90} value={aberto.desconto_extra_pct ?? 0} onChange={(e) => set("desconto_extra_pct", Number(e.target.value) || 0)} /></div>
                  <div><Label>Anuidade manual (R$)</Label><Input type="number" step="0.01" value={aberto.anuidade_manual ?? ""} placeholder="automático" onChange={(e) => set("anuidade_manual", e.target.value === "" ? null : Number(e.target.value))} /></div>
                  <div><Label>Manutenção manual (R$)</Label><Input type="number" step="0.01" value={aberto.manutencao_manual ?? ""} placeholder="automático" onChange={(e) => set("manutencao_manual", e.target.value === "" ? null : Number(e.target.value))} /></div>
                  <div className="sm:col-span-2"><Label>Canais</Label><Input value={aberto.canais ?? ""} placeholder="Airbnb, Booking, Expedia, Decolar" onChange={(e) => set("canais", e.target.value)} /></div>
                </div>
                {p && (
                  <p className="mt-3 text-xs text-[#4A4540]">
                    {p.plano ? <b>{PLANO_LABEL[p.plano]}</b> : "Plano a definir"}
                    {p.plano === "sob_medida" ? " · acima de 40 unidades: proposta sob medida" : p.cheia != null ? (
                      <> · anuidade cheia {brl(p.cheia)} (Hotmart 12x {brl(p.parcela12)}) · contrato direto {brl(p.direta)} · <b>neste lead {brl(p.anuidade)}</b> · manutenção {brl(p.manutencao)}/mês · 1º ano {brl(p.primeiroAno)} · mensal no cartão {brl(p.mensalHotmart)}</>
                    ) : null}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#E4DCCF] p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#1E3D3A]">Dados para o contrato</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>CPF ou CNPJ</Label><Input value={aberto.documento ?? ""} onChange={(e) => set("documento", e.target.value)} /></div>
                  <div><Label>Endereço do contratante</Label><Input value={aberto.endereco ?? ""} onChange={(e) => set("endereco", e.target.value)} /></div>
                  <div className="sm:col-span-2"><Label>Imóveis</Label><Input value={aberto.imoveis ?? ""} placeholder="Endereço / nome de cada imóvel" onChange={(e) => set("imoveis", e.target.value)} /></div>
                  <div><Label>Serviços adicionais</Label><Input value={aberto.adicionais ?? ""} placeholder="Nenhum / site com motor de vendas…" onChange={(e) => set("adicionais", e.target.value)} /></div>
                  <div className="grid grid-cols-3 gap-2">
                    <div><Label>Pagamento</Label>
                      <select className={campo} value={aberto.pagamento ?? "pix"} onChange={(e) => set("pagamento", e.target.value)}><option value="pix">PIX</option><option value="cartao">Cartão</option></select>
                    </div>
                    <div><Label>Vencimento</Label><Input type="number" min={1} max={28} value={aberto.vencimento ?? ""} onChange={(e) => set("vencimento", e.target.value ? Number(e.target.value) : null)} /></div>
                    <div><Label>Início</Label><Input type="date" value={aberto.inicio ?? ""} onChange={(e) => set("inicio", e.target.value || null)} /></div>
                  </div>
                </div>
              </div>

              <div>
                <Label>Histórico</Label>
                <div className="mt-1 flex gap-2">
                  <Input value={nota} placeholder="O que aconteceu (ligação, proposta, objeção…)" onChange={(e) => setNota(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addNota()} />
                  <Button variant="outline" onClick={addNota} disabled={!aberto.id || !nota.trim()}>Anotar</Button>
                </div>
                <Textarea className="mt-2 min-h-[110px] bg-white" value={aberto.notas ?? ""} onChange={(e) => set("notas", e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {waLink(aberto?.whatsapp ?? null) && (
                <a href={waLink(aberto?.whatsapp ?? null)!} target="_blank" rel="noreferrer"><Button variant="outline" className="gap-1.5"><MessageCircle className="h-4 w-4" /> WhatsApp</Button></a>
              )}
              <Button variant="outline" className="gap-1.5" onClick={gerarContrato} disabled={!aberto?.id}><FileText className="h-4 w-4" /> Gerar contrato</Button>
            </div>
            <Button onClick={() => void salvar()} disabled={salvando}>{salvando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Painel>
  );
}

