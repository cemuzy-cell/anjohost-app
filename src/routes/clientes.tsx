import { FUSOS, IDIOMAS, MOEDAS, PADRAO_DO_PAIS, PAISES, simbolo, type Idioma, type Moeda, type Pais } from "@/lib/i18n";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Building2, Loader2, Plus, Search, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cobranca } from "@/components/Cobranca";
import { LeadsSite } from "@/components/LeadsSite";
import { BlocosPicker, Painel, Vazio } from "@/components/Painel";
import { BLOCOS, BLOCOS_DO_PLANO, PLANOS, TODOS_BLOCOS, blocoLabel, carregarAcesso, listarClientes, sb, trocarCliente, type Cliente } from "@/lib/access";
import { convidarPessoa } from "@/lib/acessos.functions";

export const Route = createFileRoute("/clientes")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/clientes" } });
    const a = await carregarAcesso();
    if (!a.master) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Clientes · Anjo Host" }] }),
  component: ClientesPage,
});

const MENSAL_PADRAO: Partial<Record<Cliente["plano"], number>> = { basico: 100, completo: 200 };

type Form = Omit<Cliente, "id" | "created_at"> & { id?: string; adminNome: string; adminEmail: string };
const NOVO: Form = { tipo: "temporada", nome: "", documento: "", email: "", telefone: "", cidade: "", plano: "completo", blocos: TODOS_BLOCOS, ativo: true, observacoes: "", mensalidade: 200, dia_vencimento: 10, pais: "BR", idioma: "pt", moeda: "BRL", fuso: "America/Sao_Paulo", adminNome: "", adminEmail: "" };

function ClientesPage() {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [membros, setMembros] = useState<Record<string, number>>({});
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [atual, setAtual] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [lista, { data: m }, a] = await Promise.all([listarClientes(), sb.from("ah_membros").select("cliente_id").eq("ativo", true), carregarAcesso()]);
    const cont: Record<string, number> = {};
    for (const r of (m ?? []) as { cliente_id: string }[]) cont[r.cliente_id] = (cont[r.cliente_id] ?? 0) + 1;
    setClientes(lista);
    setMembros(cont);
    setAtual(a.cliente_id);
  }, []);
  useEffect(() => {
    void carregar().catch((e: Error) => toast.error(e.message));
  }, [carregar]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (clientes ?? []).filter((c) => !q || [c.nome, c.cidade, c.email, c.documento].some((v) => v?.toLowerCase().includes(q)));
  }, [clientes, busca]);
  const ativos = (clientes ?? []).filter((c) => c.ativo && c.plano !== "interno").length;

  async function salvar() {
    if (!form) return;
    if (!form.nome.trim()) return void toast.error("Informe o nome do cliente.");
    if (!form.blocos.length) return void toast.error("Escolha pelo menos um bloco.");
    if (form.adminEmail && !form.adminNome.trim()) return void toast.error("Informe o nome do administrador.");
    setSalvando(true);
    try {
      const { adminNome, adminEmail, id, ...dados } = form;
      const linha = { ...dados, mensalidade: Number(dados.mensalidade) || 0, dia_vencimento: Math.min(28, Math.max(1, Number(dados.dia_vencimento) || 10)), nome: dados.nome.trim(), documento: dados.documento || null, email: dados.email || null, telefone: dados.telefone || null, cidade: dados.cidade || null, observacoes: dados.observacoes || null };
      let clienteId = id;
      if (id) {
        const { error } = await sb.from("ah_clientes").update(linha).eq("id", id);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await sb.from("ah_clientes").insert(linha).select("id").single();
        if (error) throw new Error(error.message);
        clienteId = data.id as string;
      }
      if (adminEmail.trim() && clienteId) {
        const r = await convidarPessoa({ data: { clienteId, nome: adminNome, email: adminEmail, papel: "admin", blocos: form.blocos } });
        if (!r.ok) toast.error(r.error);
        else toast.success(r.convidado ? `Convite enviado para ${adminEmail}` : `${adminEmail} já tinha conta e foi incluído como administrador`);
      }
      toast.success(id ? "Cliente atualizado" : "Cliente criado");
      setForm(null);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Painel
      titulo="Painel de clientes"
      subtitulo={clientes ? `${ativos} cliente(s) ativo(s) · cada cliente vê só os próprios dados` : "Carregando…"}
      acoes={<Button onClick={() => setForm({ ...NOVO })} className="gap-2"><Plus className="h-4 w-4" /> Novo cliente</Button>}
    >
      <Tabs defaultValue={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("aba") === "leads" ? "leads" : "clientes"}>
      <TabsList className="mb-5">
        <TabsTrigger value="clientes">Clientes</TabsTrigger>
        <TabsTrigger value="cobranca">Cobrança</TabsTrigger>
        <TabsTrigger value="leads">Contatos do site</TabsTrigger>
      </TabsList>
      <TabsContent value="leads">
        <LeadsSite />
      </TabsContent>
      <TabsContent value="cobranca">
        {clientes ? <Cobranca clientes={clientes} /> : null}
      </TabsContent>
      <TabsContent value="clientes">
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A6259]" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, cidade, e-mail…" className="bg-white pl-9" />
      </div>

      {!clientes ? (
        <div className="flex justify-center py-16 text-[#6A6259]"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : !filtrados.length ? (
        <Vazio>Nenhum cliente encontrado.</Vazio>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtrados.map((c) => (
            <div key={c.id} className={"rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgb(26_32_30/0.04)] " + (c.ativo ? "border-border" : "border-dashed border-[#D8CFC2] opacity-70")}>
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#1E3D3A]/[0.07] text-[#1E3D3A]"><Building2 className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-lg font-semibold text-[#1A201E]">{c.nome}</h2>
                    <span className="rounded-full bg-[#EEE8DE] px-2 py-0.5 text-[11px] font-medium text-[#1E3D3A]">{PLANOS[c.plano]}{Number(c.mensalidade) > 0 ? ` · ${Number(c.mensalidade).toLocaleString(c.idioma === "es" ? "es-419" : "pt-BR", { style: "currency", currency: c.moeda ?? "BRL" })}/mês` : ""}</span>
                    {!c.ativo && <span className="rounded-full bg-[#B42318]/10 px-2 py-0.5 text-[11px] font-medium text-[#B42318]">inativo</span>}
                    {c.id === atual && <span className="rounded-full bg-[#D3A85B]/20 px-2 py-0.5 text-[11px] font-medium text-[#8a6420]">você está aqui</span>}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[#6A6259]">{[c.cidade, c.email, c.telefone].filter(Boolean).join(" · ") || "Sem contato cadastrado"}</p>
                  <p className="mt-2 text-xs text-[#6A6259]">
                    <Users className="mr-1 inline h-3.5 w-3.5" />{membros[c.id] ?? 0} pessoa(s) · Blocos: {c.blocos.map(blocoLabel).join(", ")}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void trocarCliente(c.id, "/")} className="gap-1.5">Entrar <ArrowRight className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" onClick={() => void trocarCliente(c.id, "/acessos")}>Acessos</Button>
                <Button size="sm" variant="outline" onClick={() => setForm({ ...NOVO, ...c, documento: c.documento ?? "", email: c.email ?? "", telefone: c.telefone ?? "", cidade: c.cidade ?? "", observacoes: c.observacoes ?? "", adminNome: "", adminEmail: "" })}>Editar</Button>
                {c.plano !== "interno" && (
                  <Button size="sm" variant="ghost" onClick={async () => {
                    const { error } = await sb.from("ah_clientes").update({ ativo: !c.ativo }).eq("id", c.id);
                    if (error) toast.error(error.message); else { toast.success(c.ativo ? "Cliente desativado: a equipe dele perde o acesso" : "Cliente reativado"); void carregar(); }
                  }}>{c.ativo ? "Desativar" : "Reativar"}</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      </TabsContent>
      </Tabs>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{form?.id ? "Editar cliente" : "Novo cliente"}</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4">
              <Campo label="Nome da empresa ou anfitrião"><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoFocus /></Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label="CNPJ ou CPF"><Input value={form.documento ?? ""} onChange={(e) => setForm({ ...form, documento: e.target.value })} /></Campo>
                <Campo label="Cidade"><Input value={form.cidade ?? ""} onChange={(e) => setForm({ ...form, cidade: e.target.value })} /></Campo>
                <Campo label="E-mail"><Input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Campo>
                <Campo label="WhatsApp"><Input value={form.telefone ?? ""} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></Campo>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label="País">
                  <Selecao valor={form.pais} opcoes={PAISES} onChange={(v) => setForm({ ...form, pais: v as Pais, ...PADRAO_DO_PAIS[v as Pais] })} />
                </Campo>
                <Campo label="Idioma do app">
                  <Selecao valor={form.idioma} opcoes={IDIOMAS} onChange={(v) => setForm({ ...form, idioma: v as Idioma })} />
                </Campo>
                <Campo label="Moeda">
                  <Selecao valor={form.moeda} opcoes={MOEDAS} onChange={(v) => setForm({ ...form, moeda: v as Moeda })} />
                </Campo>
                <Campo label="Fuso horário">
                  <Selecao valor={form.fuso} opcoes={FUSOS} onChange={(v) => setForm({ ...form, fuso: v })} />
                </Campo>
              </div>
              <Campo label="Tipo de negócio">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EEE8DE] p-1 text-sm">
                  {([["temporada", "Aluguel por temporada"], ["hotel", "Hotel / Hostel / Pousada"]] as const).map(([t, l]) => (
                    <button key={t} type="button" onClick={() => setForm({ ...form, tipo: t })} className={"rounded-lg px-2 py-1.5 font-medium " + ((form.tipo ?? "temporada") === t ? "bg-white shadow-sm" : "text-[#6A6259]")}>{l}</button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-[#6A6259]">{(form.tipo ?? "temporada") === "hotel" ? "Mostra o módulo Hotel (quartos, camas, café, contas e governança) e esconde o portal do proprietário." : "Mostra o portal do proprietário e os repasses."}</p>
              </Campo>
              <Campo label="Plano">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEE8DE] p-1 text-sm">
                  {(["basico", "completo", "personalizado"] as const).map((p) => (
                    <button key={p} type="button" onClick={() => setForm({ ...form, plano: p, blocos: BLOCOS_DO_PLANO[p] ?? form.blocos, mensalidade: MENSAL_PADRAO[p] ?? form.mensalidade })} className={"rounded-lg px-2 py-1.5 font-medium " + (form.plano === p ? "bg-white shadow-sm" : "text-[#6A6259]")}>{PLANOS[p]}</button>
                  ))}
                </div>
              </Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo label={`Mensalidade (${simbolo(form.moeda)})`}><Input inputMode="decimal" value={String(form.mensalidade).replace(".", ",")} onChange={(e) => setForm({ ...form, mensalidade: Number(e.target.value.replace(/\./g, "").replace(",", ".")) || 0 })} /></Campo>
                <Campo label="Dia do vencimento"><Input type="number" min={1} max={28} value={form.dia_vencimento} onChange={(e) => setForm({ ...form, dia_vencimento: Number(e.target.value) })} /></Campo>
              </div>
              <Campo label="Blocos contratados">
                <BlocosPicker valor={BLOCOS_DO_PLANO[form.plano] ?? form.blocos} disabled={!!BLOCOS_DO_PLANO[form.plano]} onChange={(b) => setForm({ ...form, blocos: b })} />
                {BLOCOS_DO_PLANO[form.plano] && <p className="mt-1.5 text-xs font-medium text-[#1E3D3A]">{form.plano === "basico" ? "Essencial (1 a 4 imóveis): operação, financeiro e agentes de IA; sem CRM, Comissões e RH." : "Operação (5 a 40 imóveis): acesso a todos os módulos."} Para escolher bloco a bloco, use Personalizado.</p>}
                <p className="mt-1.5 text-xs text-[#6A6259]">{BLOCOS.filter((b) => form.blocos.includes(b.id)).map((b) => b.descricao).join(" · ") || "Nenhum bloco"}</p>
              </Campo>
              <Campo label="Observações"><Textarea rows={2} value={form.observacoes ?? ""} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} /></Campo>
              <div className="rounded-xl border border-border bg-background p-4">
                <p className="text-sm font-semibold text-[#1A201E]">{form.id ? "Adicionar um administrador (opcional)" : "Administrador do cliente"}</p>
                <p className="mb-3 text-xs text-[#6A6259]">Recebe um convite por e-mail para criar a senha e depois libera os acessos da própria equipe.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo label="Nome"><Input value={form.adminNome} onChange={(e) => setForm({ ...form, adminNome: e.target.value })} /></Campo>
                  <Campo label="E-mail"><Input type="email" value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} /></Campo>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
            <Button onClick={() => void salvar()} disabled={salvando} className="gap-2">{salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Painel>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[13px]">{label}</Label>
      {children}
    </div>
  );
}

function Selecao({ valor, opcoes, onChange }: { valor: string; opcoes: Record<string, string>; onChange: (v: string) => void }) {
  return (
    <select
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      {Object.entries(opcoes).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  );
}
