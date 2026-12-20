import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, ExternalLink, FileText, LogOut, MapPin, Megaphone, MessageCircle, Plus, Search, Trash2, UserRound, Users } from "lucide-react";
import { useProfiles } from "@/modules/crm/lib/profiles";
import { LeadTarefas, fmtDataHora, useTarefas, type Tarefa } from "@/modules/crm/lib/tarefas";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import { Textarea } from "@/modules/crm/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/modules/crm/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/crm/components/ui/select";
import { ATENDENTES, MOTIVOS_PERDA, ORIGENS, ETAPAS, TIPOS, leadSchema, tipoLabel, whatsappUrl, type Lead, type LeadEtapa, type LeadInput, type LeadTipo } from "@/modules/crm/lib/leads";
import logo from "@/assets/anjohost-logo.svg";

export const Route = createFileRoute("/crm/_authenticated/leads")({
  head: () => ({
    meta: [
      { title: "Leads — Anjo Host CRM" },
      { name: "description", content: "Funil de leads de captação de temporada, venda e anúncios da Anjo Host." },
      { property: "og:title", content: "Leads — Anjo Host CRM" },
      { property: "og:description", content: "Funil de leads de captação de temporada, venda e anúncios da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadsPage,
});

const etapaDot: Record<LeadEtapa, string> = {
  novo: "bg-info",
  em_contato: "bg-primary",
  negociacao: "bg-accent-foreground",
  concluido: "bg-success",
  perdido: "bg-destructive",
};

const emptyForm = (tipo: LeadTipo): LeadInput => ({ responsavel_id: null, origem: null, atendente_cadastro: null, motivo_perda: null,
  tipo, etapa: "novo", proprietario: "", celular: "", bairro: "", email: "", endereco_completo: "", link_anuncio: "", observacoes: "",
});

function LeadsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tipo, setTipo] = useState<LeadTipo | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [editing, setEditing] = useState<Lead | null>(null);
  const [form, setForm] = useState<LeadInput | null>(null);

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const { data: profiles } = useProfiles();
  const { data: podeGerenciar = false } = useQuery({
    queryKey: ["pode-gerenciar-leads", profiles?.me],
    enabled: !!profiles?.me,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_manage_leads", { _user_id: profiles!.me! });
      if (error) throw error;
      return data === true;
    },
  });
  const somenteLeitura = !!editing && !podeGerenciar;
  const nomeDe = (id: string | null) => {
    const p = profiles?.list.find((x) => x.id === id);
    return p ? p.nome || p.email : null;
  };

  const save = useMutation({
    mutationFn: async (input: LeadInput) => {
      const payload = { ...input, email: input.email || null, endereco_completo: input.endereco_completo || null, motivo_perda: input.etapa === "perdido" ? input.motivo_perda : null, link_anuncio: input.link_anuncio || null, observacoes: input.observacoes || null };
      const q = editing
        ? supabase.from("leads").update(payload).eq("id", editing.id)
        : supabase.from("leads").insert(payload);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      toast.success(editing ? "Lead atualizado" : "Lead cadastrado");
      closeForm();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  const move = useMutation({
    mutationFn: async ({ id, etapa }: { id: string; etapa: LeadEtapa }) => {
      const { error } = await supabase.from("leads").update({ etapa }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leads"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("leads").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Lead excluído");
      closeForm();
    },
  });

  function openNew() {
    setEditing(null);
    setForm({ ...emptyForm(tipo === "todos" ? "captacao_temporada" : tipo), responsavel_id: profiles?.me ?? null });
  }
  function openEdit(l: Lead) {
    setEditing(l);
    setForm({
      tipo: l.tipo, etapa: l.etapa, proprietario: l.proprietario, celular: l.celular, bairro: l.bairro,
      link_anuncio: l.link_anuncio ?? "", observacoes: l.observacoes ?? "", responsavel_id: l.responsavel_id,
      origem: l.origem, atendente_cadastro: l.atendente_cadastro, motivo_perda: l.motivo_perda,
      email: l.email ?? "", endereco_completo: l.endereco_completo ?? "",
    });
  }
  function closeForm() {
    setForm(null);
    setEditing(null);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = leadSchema.safeParse(form);
    if (!r.success) {
      toast.error(r.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    save.mutate(r.data);
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/crm/auth", replace: true });
  }

  const filtered = useMemo(() => {
    const b = busca.toLowerCase().trim();
    return leads.filter(
      (l) =>
        (tipo === "todos" || l.tipo === tipo) &&
        (!b || [l.proprietario, l.bairro, l.celular, l.email ?? "", l.endereco_completo ?? ""].some((v) => v.toLowerCase().includes(b))),
    );
  }, [leads, tipo, busca]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: leads.length };
    TIPOS.forEach((t) => (c[t.value] = leads.filter((l) => l.tipo === t.value).length));
    return c;
  }, [leads]);

  const concluidos = leads.filter((l) => l.etapa === "concluido").length;
  const { data: tarefas = [] } = useTarefas();
  const proxima = useMemo(() => {
    const m: Record<string, Tarefa> = {};
    tarefas.forEach((t) => { if (!t.concluida && !m[t.lead_id]) m[t.lead_id] = t; });
    return m;
  }, [tarefas]);
  const atrasadas = tarefas.filter((t) => !t.concluida && new Date(t.data_hora).getTime() < Date.now()).length;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar p-5 text-sidebar-foreground md:flex">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/50">Módulo</p>
        <p className="mt-1 font-display text-lg font-semibold text-primary">CRM de Captação</p>
        <nav className="mt-8 space-y-1">
          {[{ value: "todos" as const, label: "Todos os leads" }, ...TIPOS].map((t) => (
            <button
              key={t.value}
              onClick={() => setTipo(t.value)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                tipo === t.value ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium" : "hover:bg-sidebar-accent"
              }`}
            >
              {t.label}
              <span className="text-xs opacity-70">{counts[t.value] ?? 0}</span>
            </button>
          ))}
        </nav>
        <Link to="/crm/agenda" className="mt-4 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent">
          <CalendarClock className="h-4 w-4" /> Agenda de tarefas
          {atrasadas > 0 && <span className="ml-auto rounded-full bg-destructive px-1.5 text-xs text-destructive-foreground">{atrasadas}</span>}
        </Link>
        <Link to="/crm/anuncios" className="mt-2 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent">
          <Megaphone className="h-4 w-4" /> Anúncios de imóveis
        </Link>
        <Link to="/crm/contratos" className="mt-2 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent">
          <FileText className="h-4 w-4" /> Contratos
        </Link>
        <Link to="/crm/usuarios" className="mt-2 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent">
          <Users className="h-4 w-4" /> Usuários
        </Link>
        <Link to="/crm/minha-senha" className="mt-2 flex items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm hover:bg-sidebar-accent">
          <UserRound className="h-4 w-4" /> Minha conta (e-mail e senha)
        </Link>
        <div className="mt-8 rounded-xl bg-sidebar-accent p-4">
          <p className="text-xs text-sidebar-foreground/60">Concluídos</p>
          <p className="font-display text-3xl font-semibold text-sidebar-primary">{concluidos}</p>
          <p className="text-xs text-sidebar-foreground/60">de {leads.length} leads</p>
        </div>
        <button onClick={signOut} className="mt-auto flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent">
          <LogOut className="h-4 w-4" /> Sair
        </button>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b bg-card px-6 py-4">
          <div className="mr-auto">
            <h1 className="text-2xl font-semibold">{tipo === "todos" ? "Todos os leads" : tipoLabel(tipo)}</h1>
            <p className="text-sm text-muted-foreground">{filtered.length} leads</p>
          </div>
          <div className="md:hidden w-full">
            <Select value={tipo} onValueChange={(v) => setTipo(v as LeadTipo | "todos")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os leads</SelectItem>
                {TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar proprietário, bairro..." className="w-64 pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Button asChild variant="outline" className="md:hidden"><Link to="/crm/anuncios"><Megaphone className="h-4 w-4" /> Anúncios</Link></Button>
          <Button onClick={openNew}><Plus className="h-4 w-4" /> Novo lead</Button>
          <Button variant="ghost" size="icon" className="md:hidden" onClick={signOut} aria-label="Sair"><LogOut className="h-4 w-4" /></Button>
        </header>

        <div className="flex flex-1 gap-4 overflow-x-auto p-6">
          {ETAPAS.map((etapa) => {
            const col = filtered.filter((l) => l.etapa === etapa.value);
            return (
              <section key={etapa.value} className="flex w-72 shrink-0 flex-col rounded-xl bg-secondary p-3">
                <div className="mb-3 flex items-center gap-2 px-1">
                  <span className={`h-2 w-2 rounded-full ${etapaDot[etapa.value]}`} />
                  <h2 className="text-sm font-semibold">{etapa.label}</h2>
                  <span className="ml-auto text-xs text-muted-foreground">{col.length}</span>
                </div>
                <div className="space-y-2">
                  {isLoading && <p className="px-1 text-xs text-muted-foreground">Carregando...</p>}
                  {col.map((l) => (
                    <article key={l.id} className="group rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
                      <button className="w-full text-left" onClick={() => openEdit(l)}>
                        <span className="inline-block rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent-foreground">
                          {tipoLabel(l.tipo)}
                        </span>
                        <p className="mt-2 font-medium leading-tight">{l.proprietario}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{l.bairro}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><UserRound className="h-3 w-3" />{nomeDe(l.responsavel_id) ?? "Sem responsável"}</p>
                        {(l.origem || l.atendente_cadastro) && (
                          <p className="mt-1 text-xs text-muted-foreground">{[l.origem, l.atendente_cadastro && `cad. ${l.atendente_cadastro}`].filter(Boolean).join(" · ")}</p>
                        )}
                        {l.etapa === "perdido" && l.motivo_perda && (
                          <p className="mt-1 text-xs font-medium text-destructive">Motivo: {l.motivo_perda}</p>
                        )}
                        {proxima[l.id] && (
                          <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${new Date(proxima[l.id]?.data_hora ?? "").getTime() < Date.now() ? "text-destructive" : "text-primary"}`}>
                            <CalendarClock className="h-3 w-3" />{proxima[l.id]?.titulo} · {fmtDataHora(proxima[l.id]?.data_hora ?? "")}
                          </p>
                        )}
                      </button>
                      <div className="mt-3 flex items-center gap-1">
                        <a href={whatsappUrl(l.celular)} target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded px-1.5 py-1 text-xs text-success hover:bg-muted">
                          <MessageCircle className="h-3 w-3" />{l.celular}
                        </a>
                        {l.link_anuncio && (
                          <a href={l.link_anuncio} target="_blank" rel="noreferrer" className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Abrir anúncio">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                      <Select disabled={!podeGerenciar} value={l.etapa} onValueChange={(v) => { if (v === "perdido") { openEdit(l); setForm((f) => f && { ...f, etapa: "perdido" }); } else move.mutate({ id: l.id, etapa: v as LeadEtapa }); }}>
                        <SelectTrigger className="mt-2 h-7 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {ETAPAS.map((e) => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>

      <Dialog open={!!form} onOpenChange={(o) => !o && closeForm()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{!editing ? "Novo lead" : somenteLeitura ? "Lead" : "Editar lead"}</DialogTitle></DialogHeader>
          {form && (
            <form onSubmit={submit} className="space-y-4">
              {somenteLeitura && (
                <p className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
                  Lead já cadastrado: só a supervisão pode alterar os dados, a etapa ou excluir.
                </p>
              )}
              <fieldset disabled={somenteLeitura} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Tipo</Label>
                  <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v as LeadTipo })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Etapa</Label>
                  <Select value={form.etapa} onValueChange={(v) => setForm({ ...form, etapa: v as LeadEtapa })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{ETAPAS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              {form.etapa === "perdido" && (
                <div className="space-y-1.5 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                  <Label>Motivo da recusa</Label>
                  <Select value={form.motivo_perda ?? "none"} onValueChange={(v) => setForm({ ...form, motivo_perda: v === "none" ? null : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informado</SelectItem>
                      {MOTIVOS_PERDA.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="prop">Nome do proprietário</Label>
                <Input id="prop" value={form.proprietario} onChange={(e) => setForm({ ...form, proprietario: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cel">Celular</Label>
                  <Input id="cel" placeholder="(21) 99999-9999" value={form.celular} onChange={(e) => setForm({ ...form, celular: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bairro">Bairro do imóvel</Label>
                  <Input id="bairro" placeholder="Copacabana" value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email-lead">E-mail</Label>
                <Input id="email-lead" type="email" maxLength={255} value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endereco-lead">Endereço completo</Label>
                <Textarea id="endereco-lead" rows={2} maxLength={1000} value={form.endereco_completo ?? ""} onChange={(e) => setForm({ ...form, endereco_completo: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Origem do lead</Label>
                  <Select value={form.origem ?? "none"} onValueChange={(v) => setForm({ ...form, origem: v === "none" ? null : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informado</SelectItem>
                      {ORIGENS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Atendente do cadastro</Label>
                  <Select value={form.atendente_cadastro ?? "none"} onValueChange={(v) => setForm({ ...form, atendente_cadastro: v === "none" ? null : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Não informado</SelectItem>
                      {ATENDENTES.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Responsável pelo atendimento</Label>
                <Select value={form.responsavel_id ?? "none"} onValueChange={(v) => setForm({ ...form, responsavel_id: v === "none" ? null : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Ninguém</SelectItem>
                    {(profiles?.list ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.nome || p.email}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="link">Link do anúncio</Label>
                <Input id="link" placeholder="https://..." value={form.link_anuncio} onChange={(e) => setForm({ ...form, link_anuncio: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obs">Observações</Label>
                <Textarea id="obs" rows={3} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
              </div>
              </fieldset>
              {editing ? <LeadTarefas leadId={editing.id} /> : <p className="text-xs text-muted-foreground">Salve o lead para agendar tarefas.</p>}
              <DialogFooter className="gap-2">
                {editing && podeGerenciar && (
                  <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => confirm("Excluir este lead?") && remove.mutate(editing.id)}>
                    <Trash2 className="h-4 w-4" /> Excluir
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={closeForm}>{somenteLeitura ? "Fechar" : "Cancelar"}</Button>
                {!somenteLeitura && <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvando..." : "Salvar"}</Button>}
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
