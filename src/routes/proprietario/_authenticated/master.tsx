import { locale } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { cancelOwnerBlock, retryOwnerBlock } from "@/modules/proprietario/lib/blocks.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { AppShell } from "@/modules/proprietario/components/AppShell";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/modules/proprietario/components/ui/tabs";
import { toast } from "sonner";
import { syncCanal } from "@/modules/proprietario/lib/canal.functions";
import { ManualReservation, SpreadsheetImport } from "@/modules/proprietario/components/ReservationImport";
import { MaintenanceImport } from "@/modules/proprietario/components/MaintenanceImport";
import { PmsCheck } from "@/modules/proprietario/components/PmsCheck";
import { Commissions } from "@/modules/proprietario/components/Commissions";
import { MasterAppointments } from "@/modules/proprietario/components/Appointments";
import { DemoAccess } from "@/modules/proprietario/components/DemoAccess";
import { createOwner, createTeamUser, deleteProperty, deleteUser, listUsers, importCanalListings, setUserPassword, setUserRole } from "@/modules/proprietario/lib/admin.functions";
import { useAccess } from "@/modules/proprietario/hooks/use-session";
import { brl, yearMonthKeys } from "@/modules/proprietario/lib/finance";

export const Route = createFileRoute("/proprietario/_authenticated/master")({
  head: () => ({
    meta: [
      { title: "Master — Anjo Host Investidor" },
      { name: "description", content: "Gestão de imóveis, proprietários, reservas e índices da Anjo Host." },
      { property: "og:title", content: "Master — Anjo Host Investidor" },
      { property: "og:description", content: "Gestão de imóveis, proprietários, reservas e índices da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Master,
});

function Master() {
  const { data: access, isLoading } = useAccess();
  if (isLoading) return <AppShell><p>Carregando…</p></AppShell>;
  if (!access?.isStaff) return <AppShell><p>Acesso restrito. <Link to="/proprietario/painel" className="text-primary">Voltar</Link></p></AppShell>;
  return (
    <AppShell>
      <h1 className="text-3xl font-bold">Hub master</h1>
      <p className="text-muted-foreground">Para ver exatamente o que o proprietário vê, abra “Meu imóvel” e escolha o apartamento.</p>
      {!access.isAdmin && <p className="mt-2 text-sm text-muted-foreground">Seu acesso: {access.isFinance ? "Financeiro — vê tudo, cadastra proprietários, emite relatórios e lança/exclui débitos no painel de cada imóvel." : "Supervisão — vê tudo, cadastra proprietários e emite relatórios."}</p>}
      {access.isAdmin ? (
      <Tabs defaultValue="props" className="mt-6">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="props">Apartamentos</TabsTrigger>
          <TabsTrigger value="owners">Proprietários</TabsTrigger>
          <TabsTrigger value="res">Reservas</TabsTrigger>
          <TabsTrigger value="pms">Conferência PMS</TabsTrigger>
          <TabsTrigger value="blocks">Bloqueios</TabsTrigger>
          <TabsTrigger value="agenda">Agenda</TabsTrigger>
          <TabsTrigger value="maint">Manutenções</TabsTrigger>
          <TabsTrigger value="comm">Comissões</TabsTrigger>
          <TabsTrigger value="idx">Índice m²</TabsTrigger>
          <TabsTrigger value="team">Equipe</TabsTrigger>
          <TabsTrigger value="demo">Acesso demo</TabsTrigger>
        </TabsList>
        <TabsContent value="props"><Properties /></TabsContent>
        <TabsContent value="owners"><Owners /></TabsContent>
        <TabsContent value="res"><Reservations /></TabsContent>
        <TabsContent value="pms"><PmsCheck /></TabsContent>
        <TabsContent value="blocks"><Blocks /></TabsContent>
        <TabsContent value="agenda"><MasterAppointments /></TabsContent>
        <TabsContent value="maint"><MaintenanceImport /></TabsContent>
        <TabsContent value="comm"><Commissions /></TabsContent>
        <TabsContent value="idx"><IndexM2 /></TabsContent>
        <TabsContent value="team"><Team /></TabsContent>
        <TabsContent value="demo"><DemoAccess /></TabsContent>
      </Tabs>
      ) : (
      <Tabs defaultValue="list" className="mt-6">
        <TabsList>
          <TabsTrigger value="list">Apartamentos</TabsTrigger>
          <TabsTrigger value="owners">Proprietários</TabsTrigger>
          {access.isFinance && <TabsTrigger value="comm">Comissões</TabsTrigger>}
        </TabsList>
        <TabsContent value="list"><StaffProps /></TabsContent>
        <TabsContent value="owners"><Owners /></TabsContent>
        {access.isFinance && <TabsContent value="comm"><Commissions /></TabsContent>}
      </Tabs>
      )}
    </AppShell>
  );
}

const empty = {
  id: "", name: "", owner_id: "", canal_listing_id: "", neighborhood: "", city: "São Paulo", area_m2: "", admin_fee_pct: "20",
  contract_start: "", traditional_rent: "", sale_value_base: "", rating: "", reviews_count: "", airbnb_url: "", canal_url: "", retain_cleaning_fee: "true",
};
type Form = typeof empty;
const num = (s: string) => (s === "" ? null : Number(s.replace(",", ".")));

function useHub() {
  return useQuery({
    queryKey: ["master-props"],
    queryFn: async () => {
      const [p, o] = await Promise.all([supabase.from("properties").select("*").order("name"), supabase.from("profiles").select("*").order("full_name")]);
      return { props: p.data ?? [], owners: o.data ?? [] };
    },
  });
}

function Properties() {
  const qc = useQueryClient();
  const importFn = useServerFn(importCanalListings);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<Form>(empty);
  const q = useHub();
  const del = useServerFn(deleteProperty);
  const [search, setSearch] = useState("");
  async function removeProp(id: string, name: string) {
    if (!confirm(`Excluir "${name}"? Reservas, custos, bloqueios e limpezas deste apartamento também serão apagados.`)) return;
    try { await del({ data: { id } }); toast.success("Apartamento excluído"); if (f.id === id) setF(empty); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function remove() {
    if (!f.id || !confirm(`Excluir "${f.name}"? Reservas, custos, bloqueios e limpezas deste apartamento também serão apagados.`)) return;
    try { await del({ data: { id: f.id } }); toast.success("Apartamento excluído"); setF(empty); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function doImport() {
    setBusy(true);
    try { const r = await importFn(); toast.success(`${r.total} apartamentos: ${r.created} novos, ${r.updated} atualizados`); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const row = {
      name: f.name, owner_id: f.owner_id || null, canal_listing_id: f.canal_listing_id || null,
      neighborhood: f.neighborhood || null, city: f.city || null, area_m2: num(f.area_m2) ?? 0,
      admin_fee_pct: num(f.admin_fee_pct) ?? 0, contract_start: f.contract_start || null,
      traditional_rent: num(f.traditional_rent) ?? 0, sale_value_base: num(f.sale_value_base) ?? 0,
      rating: num(f.rating), reviews_count: num(f.reviews_count), airbnb_url: f.airbnb_url || null, canal_url: f.canal_url || null,
      retain_cleaning_fee: f.retain_cleaning_fee !== "false",
    };
    if (f.id) {
      const { error } = await supabase.from("properties").update(row).eq("id", f.id);
      if (error) return void toast.error(error.message);
      toast.success("Apartamento salvo");
    } else {
      const { data: created, error } = await supabase.from("properties").insert(row).select("id").single();
      if (error) return void toast.error(error.message);
      toast.success("Apartamento criado — agora lance os custos abaixo");
      setF({ ...f, id: created.id });
    }
    qc.invalidateQueries();
  }
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form onSubmit={save} className="space-y-3 rounded-xl border bg-card p-5 lg:col-span-2">
        <h3 className="font-semibold">{f.id ? "Editar apartamento" : "Novo apartamento"}</h3>
        <F l="Nome"><Input value={f.name} onChange={set("name")} required /></F>
        <F l="Proprietário">
          <select value={f.owner_id} onChange={set("owner_id")} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
            <option value="">— sem proprietário —</option>
            {q.data?.owners.map((o) => <option key={o.id} value={o.id}>{o.full_name || o.email} ({o.email})</option>)}
          </select>
        </F>
        <F l="ID do anúncio no canal"><Input value={f.canal_listing_id} onChange={set("canal_listing_id")} /></F>
        <div className="grid grid-cols-2 gap-3">
          <F l="Bairro"><Input value={f.neighborhood} onChange={set("neighborhood")} /></F>
          <F l="Cidade"><Input value={f.city} onChange={set("city")} /></F>
          <F l="Área (m²)"><Input value={f.area_m2} onChange={set("area_m2")} inputMode="decimal" /></F>
          <F l="% administração"><Input value={f.admin_fee_pct} onChange={set("admin_fee_pct")} inputMode="decimal" /></F>
          <F l="Início do contrato"><Input type="date" value={f.contract_start} onChange={set("contract_start")} /></F>
          <F l="Aluguel tradicional (R$)"><Input value={f.traditional_rent} onChange={set("traditional_rent")} inputMode="decimal" /></F>
          <F l="Valor de venda base (R$)"><Input value={f.sale_value_base} onChange={set("sale_value_base")} inputMode="decimal" /></F>
          <F l="Nota avaliação (0–5)"><Input value={f.rating} onChange={set("rating")} inputMode="decimal" /></F>
          <F l="Nº de avaliações"><Input value={f.reviews_count} onChange={set("reviews_count")} inputMode="numeric" /></F>
        </div>
        <label className="flex items-start gap-2 rounded-md border p-2 text-sm">
          <input type="checkbox" className="mt-1" checked={f.retain_cleaning_fee === "false"} onChange={(e) => setF({ ...f, retain_cleaning_fee: e.target.checked ? "false" : "true" })} />
          <span>Não reter a taxa de limpeza<span className="block text-xs text-muted-foreground">A limpeza fica no valor da reserva; a administração é calculada sobre o líquido recebido da plataforma (total − taxa do canal).</span></span>
        </label>
        <F l="Link Airbnb"><Input value={f.airbnb_url} onChange={set("airbnb_url")} /></F>
        <F l="Link site canal"><Input value={f.canal_url} onChange={set("canal_url")} /></F>
        <div className="flex gap-2"><Button type="submit">Salvar</Button>{f.id && <Button type="button" variant="outline" onClick={() => setF(empty)}>Cancelar</Button>}{f.id && <Button type="button" variant="destructive" className="ml-auto" onClick={remove}>Excluir</Button>}</div>
        {f.id ? <PropCosts pid={f.id} /> : <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">Custos do mês: salve o apartamento para lançar fixos, variáveis e excepcionais aqui.</p>}
      </form>
      <div className="space-y-2 lg:col-span-3">
        <Button onClick={doImport} disabled={busy} className="w-full">{busy ? "Importando…" : "Importar todos os apartamentos do canal"}</Button>
        <Input placeholder="Buscar apartamento, bairro ou proprietário…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="max-h-[70vh] overflow-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="p-2">Apartamento</th><th>Proprietário</th><th>Bairro</th><th>Adm.</th><th /></tr>
            </thead>
            <tbody>
              {q.data?.props.filter((p) => {
                const o = q.data.owners.find((x) => x.id === p.owner_id);
                return `${p.name} ${p.neighborhood ?? ""} ${o?.full_name ?? ""} ${o?.email ?? ""}`.toLowerCase().includes(search.toLowerCase());
              }).map((p) => {
                const o = q.data.owners.find((x) => x.id === p.owner_id);
                return (
                  <tr key={p.id} onClick={() => setF(Object.fromEntries(Object.keys(empty).map((k) => [k, (p as Record<string, unknown>)[k] == null ? "" : String((p as Record<string, unknown>)[k])])) as Form)}
                    className={`cursor-pointer border-t hover:bg-muted/50 ${f.id === p.id ? "bg-primary/10" : ""}`}>
                    <td className="p-2 font-medium">{p.name}</td>
                    <td className="text-muted-foreground">{o ? o.full_name || o.email : "—"}</td>
                    <td className="text-muted-foreground">{p.neighborhood || "—"}</td>
                    <td>{Number(p.admin_fee_pct)}%</td>
                    <td className="pr-2 text-right whitespace-nowrap"><Link to="/proprietario/painel" search={{ p: p.id }} onClick={(e) => e.stopPropagation()} className="text-xs text-primary underline">Ver painel</Link>
                      <button type="button" title="Excluir apartamento" onClick={(e) => { e.stopPropagation(); void removeProp(p.id, p.name); }} className="ml-3 text-xs text-destructive hover:underline">Excluir</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {q.data?.props.length === 0 && <p className="text-muted-foreground">Nenhum apartamento. Importe do canal.</p>}
      </div>
    </div>
  );
}

const COST_OPTS = { fixed: ["Condomínio", "IPTU", "Internet", "TV", "Seguro"], variable: ["Luz", "Gás", "Água", "Lavanderia", "Amenities"], exceptional: ["Reforma", "Conserto", "Móveis / enxoval", "Multa", "Outros"] } as const;
function PropCosts({ pid }: { pid: string }) {
  const qc = useQueryClient();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [kind, setKind] = useState<"fixed" | "variable" | "exceptional">("fixed");
  const [cat, setCat] = useState("");
  const [amt, setAmt] = useState("");
  const [all, setAll] = useState(false);
  const mk = month + "-01";
  const q = useQuery({ queryKey: ["prop-costs", pid, mk], queryFn: async () => (await supabase.from("property_costs").select("*").eq("property_id", pid).eq("month", mk).order("kind")).data ?? [] });
  async function add() {
    if (!cat || !amt) return;
    let months = [mk];
    if (all && kind === "fixed") {
      const { data: ex } = await supabase.from("property_costs").select("month").eq("property_id", pid).eq("kind", "fixed").eq("category", cat).gte("month", mk.slice(0, 4) + "-01-01").lte("month", mk.slice(0, 4) + "-12-01");
      months = yearMonthKeys(mk).filter((m) => m === mk || !(ex ?? []).some((e) => e.month.slice(0, 10) === m));
    }
    const { error } = await supabase.from("property_costs").insert(months.map((m) => ({ property_id: pid, month: m, kind, category: cat, amount: num(amt) ?? 0 })));
    if (error) return void toast.error(error.message);
    if (months.length > 1) toast.success(`Lançado em ${months.length} meses`);
    setCat(""); setAmt(""); qc.invalidateQueries({ queryKey: ["prop-costs", pid] });
  }
  async function copyPrev() {
    const [y, m] = month.split("-").map(Number);
    const prev = new Date(y!, m! - 2, 1); const pk = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-01`;
    const { data } = await supabase.from("property_costs").select("category, amount").eq("property_id", pid).eq("month", pk).eq("kind", "fixed");
    if (!data?.length) return void toast.info("Sem custos fixos no mês anterior");
    const { error } = await supabase.from("property_costs").insert(data.map((c) => ({ property_id: pid, month: mk, kind: "fixed", category: c.category, amount: c.amount })));
    if (error) return void toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["prop-costs", pid] });
  }
  async function rm(id: string) { await supabase.from("property_costs").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["prop-costs", pid] }); }
  return (
    <div className="mt-4 space-y-2 border-t pt-4">
      <div className="flex items-center justify-between"><h4 className="text-sm font-semibold">Custos do mês <button type="button" onClick={copyPrev} className="ml-2 text-xs font-normal text-primary hover:underline">Copiar fixos do mês anterior</button></h4><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="h-8 w-40" /></div>
      {(q.data ?? []).map((c) => (
        <div key={c.id} className="flex items-center justify-between text-sm">
          <span><span className="text-xs text-muted-foreground">{c.kind === "fixed" ? "Fixo" : c.kind === "variable" ? "Variável" : "Excepcional"}</span> · {c.category}</span>
          <span className="flex items-center gap-2">{brl(Number(c.amount))}<button type="button" onClick={() => rm(c.id)} className="text-muted-foreground hover:text-destructive">✕</button></span>
        </div>
      ))}
      <div className="flex gap-2">
        <select value={kind} onChange={(e) => setKind(e.target.value as "fixed" | "variable" | "exceptional")} className="h-8 rounded-md border bg-background px-2 text-sm"><option value="fixed">Fixo</option><option value="variable">Variável</option><option value="exceptional">Excepcional</option></select>
        <Input list={`mc-${kind}`} placeholder="Categoria" value={cat} onChange={(e) => setCat(e.target.value)} className="h-8" />
        <datalist id={`mc-${kind}`}>{COST_OPTS[kind].map((o) => <option key={o} value={o} />)}</datalist>
        <Input placeholder="R$" value={amt} onChange={(e) => setAmt(e.target.value)} className="h-8 w-24" inputMode="decimal" />
        <Button type="button" size="sm" onClick={add}>+</Button>
      </div>
      {kind === "fixed" && <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Lançar em todos os meses do ano</label>}
    </div>
  );
}

function StaffProps() {
  const q = useHub();
  return (
    <div className="rounded-xl border bg-card p-5">
      {q.data?.props.map((p) => (
        <div key={p.id} className="flex items-center justify-between border-b py-2 text-sm">
          <span>{p.name} <span className="text-muted-foreground">· {p.neighborhood ?? ""}</span></span>
          <Link to="/proprietario/painel" search={{ p: p.id }} className="text-primary hover:underline">Abrir painel / relatório</Link>
        </div>
      ))}
    </div>
  );
}

function Team() {
  const create = useServerFn(createTeamUser);
  const [f, setF] = useState({ full_name: "", email: "", password: "", role: "supervisor" as "supervisor" | "finance" | "admin" });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await create({ data: f }); toast.success("Usuário da equipe criado"); setF({ full_name: "", email: "", password: "", role: "supervisor" }); }
    catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  }
  return (
    <div className="space-y-6">
    <form onSubmit={submit} className="max-w-md space-y-3 rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Criar usuário da equipe</h3>
      <F l="Nome completo"><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} required /></F>
      <F l="E-mail"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></F>
      <F l="Senha inicial"><Input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={6} required /></F>
      <F l="Perfil">
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as "supervisor" | "finance" | "admin" })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
          <option value="supervisor">Supervisão — cadastra proprietários, vê tudo, emite relatórios</option>
          <option value="finance">Financeiro — tudo da supervisão + lança e exclui débitos</option>
          <option value="admin">Master — acesso total, igual ao seu</option>
        </select>
      </F>
      <Button type="submit" disabled={busy}>Criar acesso</Button>
    </form>
    <UsersList />
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { admin: "Master", supervisor: "Supervisão", finance: "Financeiro", owner: "Proprietário" };

function UsersList() {
  const qc = useQueryClient();
  const list = useServerFn(listUsers);
  const del = useServerFn(deleteUser);
  const setPw = useServerFn(setUserPassword);
  const setRole = useServerFn(setUserRole);
  async function changeRole(u: { id: string; full_name: string; email: string }, role: string) {
    if (!confirm(`Mudar o perfil de ${u.full_name || u.email} para ${ROLE_LABEL[role]}?`)) return;
    try { await setRole({ data: { id: u.id, role: role as "owner" } }); toast.success("Perfil alterado"); qc.invalidateQueries({ queryKey: ["all-users"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  const { data: access } = useAccess();
  const [q, setQ] = useState("");
  const users = useQuery({ queryKey: ["all-users"], queryFn: () => list() });
  const dt = (s: string | null) => (s ? new Date(s).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) : "nunca entrou");
  const rows = (users.data ?? []).filter((u) => `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  async function remove(u: { id: string; email: string; full_name: string }) {
    if (!confirm(`Excluir o acesso de ${u.full_name || u.email}? A pessoa não conseguirá mais entrar e os apartamentos dela ficam sem proprietário.`)) return;
    try { await del({ data: { id: u.id } }); toast.success("Usuário excluído"); qc.invalidateQueries({ queryKey: ["all-users"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function changePw(u: { id: string; email: string; full_name: string }) {
    const pw = prompt(`Nova senha para ${u.full_name || u.email} (mínimo 6 caracteres):`);
    if (pw == null) return;
    if (pw.length < 6) return void toast.error("A senha precisa ter pelo menos 6 caracteres");
    try { await setPw({ data: { id: u.id, password: pw } }); toast.success("Senha alterada. Passe a nova senha para a pessoa."); }
    catch (e) { toast.error((e as Error).message); }
  }
  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Usuários ativos ({users.data?.length ?? 0})</h3>
        <Input placeholder="Buscar por nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
      </div>
      {users.isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}
      {users.error && <p className="text-sm text-destructive">{(users.error as Error).message}</p>}
      <div className="max-h-[32rem] overflow-auto rounded-md border text-sm">
        <table className="w-full">
          <thead className="bg-muted text-left text-xs"><tr><th className="p-2">Nome</th><th>E-mail</th><th>Perfil</th><th>Criado em</th><th>Último acesso</th><th /></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="p-2">{u.full_name || "—"}</td>
                <td>{u.email}</td>
                <td>
                  <select className="rounded border bg-background px-1 py-0.5 text-xs" value={["admin","finance","supervisor"].find((r) => u.roles.includes(r)) ?? "owner"} disabled={u.id === access?.userId} onChange={(e) => changeRole(u, e.target.value)}>
                    {["owner","supervisor","finance","admin"].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </td>
                <td className="whitespace-nowrap">{dt(u.created_at)}</td>
                <td className="whitespace-nowrap">{dt(u.last_sign_in_at)}</td>
                <td className="space-x-3 whitespace-nowrap p-2 text-right">
                  <button type="button" onClick={() => changePw(u)} className="text-xs text-primary hover:underline">Alterar senha</button>
                  {u.id !== access?.userId && <button type="button" onClick={() => remove(u)} className="text-xs text-destructive hover:underline">Excluir</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OwnerMulti({ props, owners }: { props: { id: string; name: string; owner_id: string | null }[]; owners: { id: string; full_name: string | null; email: string | null }[] }) {
  const qc = useQueryClient();
  const [oid, setOid] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const links = useQuery({ queryKey: ["property_owners"], queryFn: async () => (await supabase.from("property_owners").select("property_id,user_id")).data ?? [] });
  const ownersOf = (pid: string) => new Set([...(links.data ?? []).filter((l) => l.property_id === pid).map((l) => l.user_id), ...props.filter((p) => p.id === pid && p.owner_id).map((p) => p.owner_id!)]);
  function pick(id: string) { setOid(id); setSel(props.filter((p) => ownersOf(p.id).has(id)).map((p) => p.id)); }
  async function save() {
    const removed = props.filter((p) => ownersOf(p.id).has(oid) && !sel.includes(p.id)).map((p) => p.id);
    const r1 = sel.length ? await supabase.from("property_owners").upsert(sel.map((property_id) => ({ property_id, user_id: oid })), { onConflict: "property_id,user_id" }) : { error: null };
    const noMain = props.filter((p) => sel.includes(p.id) && !p.owner_id).map((p) => p.id);
    const r2 = noMain.length ? await supabase.from("properties").update({ owner_id: oid }).in("id", noMain) : { error: null };
    let err = r1.error ?? r2.error;
    for (const pid of removed) {
      const d = await supabase.from("property_owners").delete().eq("property_id", pid).eq("user_id", oid);
      err = err ?? d.error;
      if (props.find((p) => p.id === pid)?.owner_id === oid) {
        const other = [...ownersOf(pid)].find((u) => u !== oid) ?? null;
        const u = await supabase.from("properties").update({ owner_id: other }).eq("id", pid);
        err = err ?? u.error;
      }
    }
    if (err) return void toast.error(err.message);
    toast.success("Apartamentos do proprietário atualizados"); qc.invalidateQueries();
  }
  const name = (u: string) => { const o = owners.find((x) => x.id === u); return o?.full_name || o?.email || "?"; };
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Apartamentos de um proprietário</h3>
      <p className="text-xs text-muted-foreground">Um apartamento pode ter dois ou mais proprietários: escolha cada um e marque o apartamento. Todos veem o mesmo painel.</p>
      <select value={oid} onChange={(e) => pick(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
        <option value="">Escolha o proprietário…</option>
        {owners.map((o) => <option key={o.id} value={o.id}>{o.full_name || o.email}</option>)}
      </select>
      {oid && <>
        <div className="grid max-h-56 grid-cols-2 gap-1 overflow-auto rounded-md border p-2 text-sm">
          {props.map((p) => {
            const others = [...ownersOf(p.id)].filter((u) => u !== oid);
            return (
              <label key={p.id} className="flex items-center gap-2">
                <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
                {p.name}{others.length > 0 && <span className="text-[10px] text-muted-foreground">(também: {others.map(name).join(", ")})</span>}
              </label>
            );
          })}
        </div>
        <Button size="sm" onClick={save}>Salvar {sel.length} apartamento(s)</Button>
      </>}
    </div>
  );
}

function Owners() {
  const qc = useQueryClient();
  const create = useServerFn(createOwner);
  const q = useHub();
  const [f, setF] = useState({ full_name: "", email: "", password: "" });
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await create({ data: { ...f, property_ids: sel } }); toast.success("Proprietário criado"); setF({ full_name: "", email: "", password: "" }); setSel([]); qc.invalidateQueries(); }
    catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  }
  async function assign(pid: string, owner: string) {
    const { error } = await supabase.from("properties").update({ owner_id: owner || null }).eq("id", pid);
    if (error) return void toast.error(error.message);
    qc.invalidateQueries();
  }
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form onSubmit={submit} className="space-y-3 rounded-xl border bg-card p-5 lg:col-span-2">
        <h3 className="font-semibold">Criar proprietário</h3>
        <F l="Nome completo"><Input value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} required /></F>
        <F l="E-mail"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></F>
        <F l="Senha inicial"><Input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={6} required /></F>
        <div>
          <Label className="text-xs">Apartamentos</Label>
          <div className="mt-1 max-h-48 space-y-1 overflow-auto rounded-md border p-2 text-sm">
            {q.data?.props.map((p) => (
              <label key={p.id} className="flex items-center gap-2">
                <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
                {p.name}
              </label>
            ))}
          </div>
        </div>
        <Button type="submit" disabled={busy}>Criar e enviar acesso</Button>
        <p className="text-xs text-muted-foreground">Envie o e-mail e a senha ao proprietário; ele já entra direto no painel.</p>
      </form>
      <div className="rounded-xl border bg-card p-5 lg:col-span-3">
        <OwnerMulti props={q.data?.props ?? []} owners={q.data?.owners ?? []} />
        <h3 className="mb-3 mt-6 font-semibold">Designar apartamentos (um a um)</h3>
        {q.data?.props.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-3 border-b py-2 text-sm">
            <span>{p.name}</span>
            <select value={p.owner_id ?? ""} onChange={(e) => assign(p.id, e.target.value)} className="h-8 w-64 rounded-md border bg-background px-2">
              <option value="">— sem proprietário —</option>
              {q.data.owners.map((o) => <option key={o.id} value={o.id}>{o.full_name || o.email}</option>)}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function Reservations() {
  const qc = useQueryClient();
  const sync = useServerFn(syncCanal);
  const today = new Date();
  const [from, setFrom] = useState(new Date(today.getFullYear(), today.getMonth() - 3, 1).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date(today.getFullYear(), today.getMonth() + 6, 0).toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [fProp, setFProp] = useState("");
  const [fMonth, setFMonth] = useState("");
  const [fText, setFText] = useState("");
  const q = useQuery({
    queryKey: ["master-res"],
    queryFn: async () => {
      const all: Res[] = [];
      for (let i = 0; i < 50; i++) {
        const { data, error } = await supabase.from("reservations").select("*").order("check_in", { ascending: false }).order("id").range(i * 1000, i * 1000 + 999);
        if (error) throw error;
        all.push(...((data ?? []) as Res[]));
        if (!data || data.length < 1000) break;
      }
      const p = await supabase.from("properties").select("id,name,owner_id").order("name");
      return { res: all, props: p.data ?? [] };
    },
  });
  const filtered = useMemo(() => {
    const t = fText.trim().toLowerCase();
    return (q.data?.res ?? []).filter((r) =>
      (!fProp || r.property_id === fProp) &&
      (!fMonth || (r.check_in.slice(0, 7) <= fMonth && r.check_out.slice(0, 7) >= fMonth)) &&
      (!t || `${r.guest_name ?? ""} ${r.channel ?? ""}`.toLowerCase().includes(t)));
  }, [q.data, fProp, fMonth, fText]);
  const shown = filtered.slice(0, 500);
  async function doSync() {
    setBusy(true);
    try { const r = await sync({ data: { from, to } }); toast.success(`${r.count} reservas sincronizadas`); qc.invalidateQueries(); }
    catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  const isAdmin = !!useAccess().data?.isAdmin;
  async function delRes(r: Res) {
    if (!confirm(`Excluir a reserva de ${r.guest_name || "hóspede"} (${r.check_in} → ${r.check_out})?${r.canal_id ? "\n\nAtenção: reservas da Canal voltam na próxima sincronização se ainda existirem lá." : ""}`)) return;
    const { error } = await supabase.from("reservations").delete().eq("id", r.id);
    if (error) return void toast.error(error.message);
    toast.success("Reserva excluída"); qc.invalidateQueries();
  }
  async function saveOverride(id: string, v: string, note: string) {
    const { error } = await supabase.from("reservations").update({ override_value: num(v), override_note: note || null }).eq("id", id);
    if (error) return void toast.error(error.message);
    toast.success("Valor corrigido"); qc.invalidateQueries();
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <F l="De"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></F>
        <F l="Até"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></F>
        <Button onClick={doSync} disabled={busy}>{busy ? "Sincronizando…" : "Sincronizar reservas do canal"}</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ManualReservation props={q.data?.props ?? []} />
        <SpreadsheetImport />
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <F l="Apartamento">
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={fProp} onChange={(e) => setFProp(e.target.value)}>
            <option value="">Todos</option>
            {(q.data?.props ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.owner_id ? "" : " (sem proprietário)"}</option>)}
          </select>
        </F>
        <F l="Mês"><Input type="month" value={fMonth} onChange={(e) => setFMonth(e.target.value)} /></F>
        <F l="Hóspede ou canal"><Input value={fText} onChange={(e) => setFText(e.target.value)} placeholder="Buscar…" /></F>
        {fProp && <Link to="/proprietario/painel" search={{ p: fProp }} className="text-sm text-primary underline">Ver como o proprietário vê</Link>}
        <p className="ml-auto text-xs text-muted-foreground">{q.isLoading ? "Carregando…" : `${filtered.length} de ${q.data?.res.length ?? 0} reservas${filtered.length > 500 ? " · mostrando 500, use os filtros" : ""}`}</p>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr><th className="p-3">Apartamento</th><th>Hóspede</th><th>Datas</th><th>Base (sem limpeza/canal)</th><th>Valor corrigido</th><th>Observação</th><th /></tr>
          </thead>
          <tbody>
            {shown.map((r) => <ResRow key={r.id} r={r} prop={q.data?.props.find((p) => p.id === r.property_id)?.name} onSave={saveOverride} onDelete={isAdmin ? delRes : undefined} />)}
          </tbody>
        </table>
        {q.data && filtered.length === 0 && <p className="p-4 text-muted-foreground">Nenhuma reserva encontrada.</p>}
      </div>
    </div>
  );
}

type Res = { id: string; property_id: string; canal_id?: string | null; guest_name: string | null; status: string | null; check_in: string; check_out: string; total_value: number; override_value: number | null; override_note: string | null; channel?: string | null; base_value?: number | null };
function ResRow({ r, prop, onSave, onDelete }: { r: Res; prop?: string | undefined; onSave: (id: string, v: string, n: string) => void; onDelete?: ((r: Res) => void) | undefined }) {
  const [v, setV] = useState(r.override_value == null ? "" : String(r.override_value));
  const [n, setN] = useState(r.override_note ?? "");
  return (
    <tr className="border-t">
      <td className="p-3">{prop}</td><td>{r.guest_name}{r.status === "canceled" && <span className="ml-1 text-destructive">(cancelada)</span>}</td>
      <td className="whitespace-nowrap">{r.check_in} → {r.check_out}</td><td>{brl(Number(r.base_value ?? r.total_value))}<div className="text-[10px] text-muted-foreground">{r.channel ?? "—"} · total {brl(Number(r.total_value))}</div></td>
      <td><Input value={v} onChange={(e) => setV(e.target.value)} className="h-8 w-28" placeholder="—" /></td>
      <td><Input value={n} onChange={(e) => setN(e.target.value)} className="h-8 w-40" /></td>
      <td className="whitespace-nowrap pr-3"><Button size="sm" variant="outline" onClick={() => onSave(r.id, v, n)}>Salvar</Button>{onDelete && <Button size="sm" variant="ghost" className="ml-1 text-destructive" onClick={() => onDelete(r)}>Excluir</Button>}</td>
    </tr>
  );
}

function Blocks() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["master-blocks"],
    queryFn: async () => {
      const [b, p] = await Promise.all([supabase.from("owner_blocks").select("*").order("start_date", { ascending: false }), supabase.from("properties").select("id,name")]);
      return { blocks: b.data ?? [], props: p.data ?? [] };
    },
  });
  const retry = useServerFn(retryOwnerBlock);
  const cancel = useServerFn(cancelOwnerBlock);
  async function resend(id: string) {
    try {
      const r = await retry({ data: { id } });
      toast.success(r.pms ? "Bloqueado no PMS" : "Reenviado");
    } catch (e) { toast.error((e as Error).message); }
    qc.invalidateQueries({ queryKey: ["master-blocks"] });
  }
  async function remove(id: string) {
    if (!confirm("Cancelar este bloqueio? As datas voltam a ficar disponíveis no PMS.")) return;
    try {
      const r = await cancel({ data: { id } });
      toast.success(r.canalManual ? "Bloqueio cancelado. Libere as datas também no canal." : "Bloqueio cancelado");
    } catch (e) { toast.error((e as Error).message); }
    qc.invalidateQueries({ queryKey: ["master-blocks"] });
  }
  const today = new Date().toISOString().slice(0, 10);
  const status = (ok: boolean, err: string | null, id: string, end: string) => ok ? <span className="font-medium text-success">✓ Enviado</span> : end <= today ? <span className="text-muted-foreground">—</span> : (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={() => resend(id)}>Reenviar</Button>
      {err && <span className="max-w-48 truncate text-xs text-destructive" title={err}>{err}</span>}
    </div>
  );
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
          <tr><th className="p-3">Apartamento</th><th>Tipo</th><th>Datas</th><th>Hóspedes</th><th>Nome</th><th>Telefone</th><th>PMS</th><th>canal</th><th></th></tr>
        </thead>
        <tbody>
          {q.data?.blocks.map((b) => (
            <tr key={b.id} className="border-t">
              <td className="p-3">{q.data.props.find((p) => p.id === b.property_id)?.name}</td>
              <td>{b.kind === "own_use" ? "Uso próprio" : "Reserva do proprietário"}</td>
              <td className="whitespace-nowrap">{b.start_date} → {b.end_date}</td>
              <td>{b.guests_count ?? "—"}</td><td>{b.guest_full_name ?? "—"}</td><td>{b.guest_phone ?? "—"}</td>
              <td className="pr-3">{status(b.pms_synced, b.pms_error, b.id, b.end_date)}</td>
              <td className="pr-3">{status(b.canal_synced, b.canal_error, b.id, b.end_date)}</td>
              <td className="pr-3"><Button size="sm" variant="ghost" onClick={() => remove(b.id)}>Cancelar</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {q.data?.blocks.length === 0 && <p className="p-4 text-muted-foreground">Nenhum bloqueio solicitado.</p>}
    </div>
  );
}

function IndexM2() {
  const qc = useQueryClient();
  const [f, setF] = useState({ neighborhood: "", month: new Date().toISOString().slice(0, 7), price_m2: "" });
  const q = useQuery({ queryKey: ["idx"], queryFn: async () => (await supabase.from("region_m2_index").select("*").order("month", { ascending: false })).data ?? [] });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("region_m2_index").upsert({ neighborhood: f.neighborhood, month: f.month + "-01", price_m2: num(f.price_m2) ?? 0, source: "FipeZap" }, { onConflict: "neighborhood,month" });
    if (error) return void toast.error(error.message);
    toast.success("Índice salvo"); qc.invalidateQueries();
  }
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form onSubmit={save} className="space-y-3 rounded-xl border bg-card p-5">
        <h3 className="font-semibold">Lançar FipeZap do mês</h3>
        <p className="text-xs text-muted-foreground">Escreva o bairro igual ao cadastro do apartamento. O valor de venda é recalculado por área × preço do m².</p>
        <F l="Bairro"><Input value={f.neighborhood} onChange={(e) => setF({ ...f, neighborhood: e.target.value })} required /></F>
        <F l="Mês"><Input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} required /></F>
        <F l="Preço do m² (R$)"><Input value={f.price_m2} onChange={(e) => setF({ ...f, price_m2: e.target.value })} required inputMode="decimal" /></F>
        <Button type="submit">Salvar</Button>
      </form>
      <div className="rounded-xl border bg-card p-5 lg:col-span-2">
        {q.data?.map((i) => <div key={i.id} className="flex justify-between border-b py-2 text-sm"><span>{i.neighborhood} · {i.month.slice(0, 7)}</span><span className="font-medium">{brl(Number(i.price_m2))}/m²</span></div>)}
      </div>
    </div>
  );
}

function F({ l, children }: { l: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs">{l}</Label>{children}</div>;
}
