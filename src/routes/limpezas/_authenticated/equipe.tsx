import { createFileRoute } from "@tanstack/react-router";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Checkbox } from "@/modules/limpezas/components/ui/checkbox";
import { PROFILE_LABEL, useCompanies, useMe, useTeam } from "@/modules/limpezas/lib/app";
import { useServerFn } from "@tanstack/react-start";
import { createUser, listAccountEmails, updateUserAccount } from "@/modules/limpezas/lib/users.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/modules/limpezas/components/ui/dialog";
import { Label } from "@/modules/limpezas/components/ui/label";
import { accessProfile, canCreateRole, profileRoles, type AccessProfile } from "@/modules/limpezas/lib/company-team";
import { ProfessionalApplications } from "@/modules/limpezas/components/ProfessionalApplications";

export const Route = createFileRoute("/limpezas/_authenticated/equipe")({
  head: () => ({
    meta: [
      { title: "Equipe e clientes — Anjo Host" },
      { name: "description", content: "Defina perfis de acesso da equipe e dos clientes." },
      { property: "og:title", content: "Equipe e clientes — Anjo Host" },
      { property: "og:description", content: "Defina perfis de acesso da equipe e dos clientes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Team,
});

function Team() {
  const qc = useQueryClient();
  const { data: team = [] } = useTeam();
  const { data: companies = [] } = useCompanies();
  const { data: me } = useMe();
  const isMaster = !!me?.isMaster;
  const [company, setCompany] = useState("");
  const listEmails = useServerFn(listAccountEmails);
  const { data: accounts = [], isSuccess: accountsLoaded } = useQuery({ queryKey: ["account-emails"], enabled: isMaster, queryFn: () => listEmails() });
  const [editing, setEditing] = useState<{ id: string; name: string; email: string } | null>(null);
  const isStaff = me?.role === "supervisor";
  const membership = useMutation({
    mutationFn: async ({ userId, companyId, checked }: { userId: string; companyId: string; checked: boolean }) => {
      const result = checked
        ? await supabase.from("company_team").insert({ user_id: userId, company_id: companyId })
        : await supabase.from("company_team").delete().eq("user_id", userId).eq("company_id", companyId);
      if (result.error) throw result.error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["team"] }); toast.success("Vínculo atualizado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const setRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AccessProfile | "" }) => {
      const { error: e1 } = await supabase.from("user_roles").delete().eq("user_id", userId);
      if (e1) throw e1;
      if (role) {
        const rows = profileRoles(role).map(role => ({ user_id: userId, role }));
        const { error } = await supabase.from("user_roles").insert(rows);
        if (error) throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["team"] }); toast.success("Perfil atualizado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const setCompanyOf = useMutation({
    mutationFn: async ({ userId, companyId }: { userId: string; companyId: string | null }) => {
      const { error } = await supabase.from("profiles").update({ company_id: companyId }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
    onError: (e) => toast.error((e as Error).message),
  });

  const markCleaningClient = useMutation({
    mutationFn: async ({ companyId, checked }: { companyId: string; checked: boolean }) => {
      const { error } = await supabase.from("companies").update({ is_anjohost_cleaning_client: checked }).eq("id", companyId);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); toast.success("Empresa atualizada"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const addCompany = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("companies").insert({ name: company });
      if (error) throw error;
    },
    onSuccess: () => { setCompany(""); qc.invalidateQueries({ queryKey: ["companies"] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";

  return (
    <>
      <PageHeader eyebrow="Acessos" title="Equipe e clientes" />
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel overflow-x-auto lg:col-span-8">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr><th className="p-4">Pessoa</th><th className="p-4">Perfil</th><th className="p-4">Empresas vinculadas</th>{isMaster && <th className="p-4">Conta</th>}</tr>
            </thead>
            <tbody className="divide-y">
              {team.map((p) => {
                const role = accessProfile(p.roles);
                const locked = !isStaff || ((role === "master" || role === "client" || role === "maintenance" || role === "operator" || role === "cleaning_supervisor") && !isMaster);
                return (
                  <tr key={p.id}>
                    <td className="p-4 font-medium">{p.full_name ?? "—"}</td>
                    <td className="p-4">
                      <SelectSalvar className={sel} valor={role} disabled={locked} avisar={false} onSalvar={(v) => setRole.mutateAsync({ userId: p.id, role: v as AccessProfile | "" })}>
                        <option value="">Sem acesso</option>
                        {(Object.keys(PROFILE_LABEL) as AccessProfile[]).filter((r) => isMaster || r === "cleaner" || r === "cleaning_supervisor" || r === role).map((r) => <option key={r} value={r}>{PROFILE_LABEL[r]}</option>)}
                      </SelectSalvar>
                    </td>
                    <td className="p-4">
                      {role === "cleaner" || role === "operator" || role === "cleaning_supervisor" ? (
                        <div className="flex min-w-48 flex-col gap-2">
                          {companies.map((co) => <label key={co.id} className="flex items-center gap-2 text-xs">
                            <Checkbox checked={p.companyIds.includes(co.id)} disabled={!isStaff || membership.isPending} onCheckedChange={(checked) => membership.mutate({ userId: p.id, companyId: co.id, checked: checked === true })} />
                            {co.name}
                          </label>)}
                          {!companies.length && <span className="text-muted-foreground">Sem empresas vinculadas</span>}
                        </div>
                      ) : role === "client" ? (
                        <SelectSalvar className={sel} disabled={!isMaster} valor={p.company_id ?? ""} avisar={false} onSalvar={(v) => setCompanyOf.mutateAsync({ userId: p.id, companyId: v || null })}>
                          <option value="">Selecione…</option>
                          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </SelectSalvar>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                    {isMaster && <td className="p-4"><Button size="icon" variant="outline" disabled={!accountsLoaded} aria-label={`Editar conta de ${p.full_name ?? "usuário"}`} title="Editar nome, e-mail e senha" onClick={() => setEditing({ id: p.id, name: p.full_name ?? "", email: accounts.find(a => a.id === p.id)?.email ?? "" })}><Pencil className="size-4" /></Button></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t p-4 text-xs text-muted-foreground">
            Master cria qualquer perfil; clientes criam supervisores, operadores e faxineiras; a supervisão cria faxineiras.
          </p>
        </section>
        {isStaff && <section className="panel p-5 lg:col-span-4">
          <span className="eyebrow">Empresas de temporada</span>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (company.trim()) addCompany.mutate(); }}>
            <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Nome da empresa" />
            <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Adicionar"><Plus className="size-4" /></Button>
          </form>
          <ul className="mt-4 divide-y">
            {companies.map((c) => (
              <li key={c.id} className="py-4" aria-label={`Empresa ${c.name}`}>
                <h3 className="text-sm font-semibold">{c.name}</h3>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <Checkbox checked={c.is_anjohost_cleaning_client} disabled={markCleaningClient.isPending} onCheckedChange={(checked) => markCleaningClient.mutate({ companyId: c.id, checked: checked === true })} />
                  Cliente Anjo Host Limpeza
                </label>
                {isMaster && <fieldset className="mt-3">
                  <legend className="text-xs font-medium text-muted-foreground">Usuários clientes vinculados</legend>
                  <div className="mt-2 flex flex-col gap-2">
                    {team.filter((person) => person.roles.includes("client")).map((person) => (
                      <label key={person.id} className="flex items-start gap-2 text-sm">
                        <Checkbox className="mt-0.5 shrink-0" checked={person.company_id === c.id} disabled={setCompanyOf.isPending} onCheckedChange={(checked) => setCompanyOf.mutate({ userId: person.id, companyId: checked === true ? c.id : null })} />
                        <span>{person.full_name ?? "Sem nome"}{person.company_id && person.company_id !== c.id && <span className="block text-xs text-muted-foreground">Vinculado a {companies.find((co) => co.id === person.company_id)?.name ?? "outra empresa"}</span>}</span>
                      </label>
                    ))}
                    {!team.some((person) => person.roles.includes("client")) && <p className="text-xs text-muted-foreground">Nenhum usuário cliente cadastrado.</p>}
                  </div>
                </fieldset>}
              </li>
            ))}
          </ul>
        </section>}
        {isStaff && <ProfessionalApplications />}
        {(isStaff || me?.role === "client") && <NewUser />}
      </div>
      {editing && <AccountEditor key={editing.id} account={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AccountEditor({ account, onClose }: { account: { id: string; name: string; email: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const update = useServerFn(updateUserAccount);
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState("");
  const save = useMutation({
    mutationFn: () => update({ data: { userId: account.id, name, email, ...(password ? { password } : {}) } }),
    onSuccess: () => { ["team", "me", "account-emails"].forEach(key => qc.invalidateQueries({ queryKey: [key] })); toast.success("Conta atualizada"); onClose(); },
    onError: e => toast.error((e as Error).message),
  });
  return <Dialog open onOpenChange={open => { if (!open && !save.isPending) onClose(); }}><DialogContent><DialogHeader><DialogTitle>Editar conta</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={e => { e.preventDefault(); save.mutate(); }}>
    <div className="space-y-1.5"><Label htmlFor="account-name">Nome</Label><Input id="account-name" required value={name} onChange={e => setName(e.target.value)} /></div>
    <div className="space-y-1.5"><Label htmlFor="account-email">E-mail</Label><Input id="account-email" required type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
    <div className="space-y-1.5"><Label htmlFor="account-password">Nova senha</Label><Input id="account-password" type="password" minLength={6} autoComplete="new-password" placeholder="Deixe vazio para manter a senha" value={password} onChange={e => setPassword(e.target.value)} /></div>
    <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar alterações"}</Button>
  </form></DialogContent></Dialog>;
}

function NewUser() {
  const qc = useQueryClient();
  const { data: companies = [] } = useCompanies();
  const create = useServerFn(createUser);
  const { data: me } = useMe();
  const [f, setF] = useState({ name: "", email: "", password: "", role: "cleaner" as AccessProfile, companyId: "", companyIds: [] as string[] });
  const defRole: AccessProfile = me?.role === "client" && !me?.isMaster ? "supervisor" : "cleaner";
  if (me && !canCreateRole(me.isMaster ? ["master"] : [me.role ?? ""], f.role)) setF({ ...f, role: defRole });
  const m = useMutation({
    mutationFn: () => create({ data: { ...f, companyId: f.role === "client" && f.companyId ? f.companyId : null } }),
    onSuccess: () => {
      toast.success("Usuário criado. Envie o e-mail e a senha para a pessoa.");
      setF({ name: "", email: "", password: "", role: defRole, companyId: "", companyIds: [] });
      qc.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const sel = "h-9 w-full rounded-md border border-input bg-card px-2 text-sm";
  return (
    <section className="panel p-5 lg:col-span-12">
      <span className="eyebrow">Criar usuário</span>
      <form className="mt-3 grid gap-3 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <Input required placeholder="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input required type="email" placeholder="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Input required minLength={6} placeholder="Senha inicial" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <select className={sel} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as AccessProfile })}>
          {(Object.keys(PROFILE_LABEL) as AccessProfile[]).filter((r) => me?.isMaster || canCreateRole([me?.role ?? ""], r)).map((r) => <option key={r} value={r}>{PROFILE_LABEL[r]}</option>)}
        </select>
        <select className={sel} disabled={f.role !== "client"} value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>
          <option value="">{f.role === "client" ? "Empresa…" : "—"}</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button type="submit" className="rounded-full" disabled={m.isPending}>{m.isPending ? "Criando…" : "Criar usuário"}</Button>
        {["cleaner", "operator", "cleaning_supervisor"].includes(f.role) && me?.role !== "client" && <fieldset className="md:col-span-6">
          <legend className="mb-2 text-sm font-medium">Empresas vinculadas</legend>
          <div className="flex flex-wrap gap-4">{companies.map((co) => <label key={co.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={f.companyIds.includes(co.id)} onCheckedChange={(checked) => setF({ ...f, companyIds: checked === true ? [...f.companyIds, co.id] : f.companyIds.filter(id => id !== co.id) })} />{co.name}
          </label>)}</div>
        </fieldset>}
      </form>
    </section>
  );
}
