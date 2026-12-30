import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe, type Role } from "@/modules/rh/hooks/use-me";
import { createEmployee } from "@/modules/rh/lib/users.functions";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/_authenticated/funcionarios")({
  head: () => ({ meta: [{ title: "Funcionários — Anjo Host ERP" }, { name: "description", content: "Gestão de funcionários e perfis." }] }),
  component: Funcionarios,
});

const emptyForm = { recordId: "", fullName: "", email: "", password: "", cargo: "", role: "funcionario" as "funcionario" | "gestor" | "rh" };

function Funcionarios() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const create = useServerFn(createEmployee);
  const [form, setForm] = useState(emptyForm);
  const emptyJor = { entrada: "", saida_intervalo: "", volta_intervalo: "", saida: "", dias: "" };
  const [jor, setJor] = useState(emptyJor);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["funcionarios"],
    queryFn: async () => {
      const [{ data: profs }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").order("full_name"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      return (profs ?? []).map((p) => ({ ...p, roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as Role) }));
    },
  });
  const list = q.data ?? [];
  const canSee = !!(me?.isMaster || me?.roles?.includes("rh"));
  const fichas = useQuery({
    queryKey: ["fichas"],
    enabled: canSee,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    queryFn: async () => ((await (supabase as any).from("employee_records").select("id, full_name, cargo, situacao, cpf, user_id").order("full_name")).data ?? []) as { id: string; full_name: string; cargo: string | null; situacao: string; cpf: string | null; user_id: string | null }[],
  });
  const managers = list.filter((p) => p.roles.includes("gestor") || p.roles.includes("rh"));

  async function toggleRole(userId: string, role: "rh" | "gestor", on: boolean) {
    const { error } = on
      ? await supabase.from("user_roles").insert({ user_id: userId, role })
      : await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
    if (error) toast.error("Apenas o master pode alterar perfis.");
    qc.invalidateQueries({ queryKey: ["funcionarios"] });
  }

  async function update(id: string, patch: { cargo?: string; manager_id?: string | null }) {
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
    qc.invalidateQueries({ queryKey: ["funcionarios"] });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await create({ data: { ...form, cargo: form.cargo || undefined, recordId: form.recordId || undefined, jornada: { ...jor, dias: jor.dias || undefined } } });
      toast.success("Usuário criado. Agora preencha a ficha de cadastro.");
      setForm(emptyForm);
      setJor(emptyJor);
      qc.invalidateQueries({ queryKey: ["funcionarios"] });
      if (!form.recordId) navigate({ to: "/rh/ficha/$id", params: { id: res.recordId } });
      qc.invalidateQueries({ queryKey: ["fichas"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar");
    } finally {
      setBusy(false);
    }
  }

  const sel = "h-9 rounded-md border bg-background px-2 text-sm";

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-3xl font-semibold">Funcionários</h1>

      {(me?.isMaster || me?.isRH) && (
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
          <h2 className="flex items-center gap-2 font-semibold sm:col-span-2 lg:col-span-3"><UserPlus className="h-4 w-4 text-primary" /> {form.recordId ? `Criar acesso para ${form.fullName}` : "Novo usuário"}</h2>
          <div className="space-y-2"><Label>Nome completo</Label><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div className="space-y-2"><Label>E-mail</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="space-y-2"><Label>Senha inicial</Label><Input required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div className="space-y-2"><Label>Cargo</Label><Input value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} /></div>
          <div className="space-y-2">
            <Label>Perfil</Label>
            <select className={`${sel} w-full`} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as typeof form.role })}>
              <option value="funcionario">Funcionário</option><option value="gestor">Gestor</option>{me?.isMaster && <option value="rh">Supervisor</option>}
            </select>
          </div>
          <h3 className="pt-2 text-sm font-semibold sm:col-span-2 lg:col-span-3">Jornada de trabalho</h3>
          <div className="space-y-2"><Label>Entrada</Label><Input type="time" value={jor.entrada} onChange={(e) => setJor({ ...jor, entrada: e.target.value })} /></div>
          <div className="space-y-2"><Label>Saída intervalo</Label><Input type="time" value={jor.saida_intervalo} onChange={(e) => setJor({ ...jor, saida_intervalo: e.target.value })} /></div>
          <div className="space-y-2"><Label>Volta intervalo</Label><Input type="time" value={jor.volta_intervalo} onChange={(e) => setJor({ ...jor, volta_intervalo: e.target.value })} /></div>
          <div className="space-y-2"><Label>Saída</Label><Input type="time" value={jor.saida} onChange={(e) => setJor({ ...jor, saida: e.target.value })} /></div>
          <div className="space-y-2"><Label>Dias</Label><Input placeholder="Ex.: Seg a Sex" value={jor.dias} onChange={(e) => setJor({ ...jor, dias: e.target.value })} /></div>
          <div className="flex items-end"><Button type="submit" disabled={busy} className="w-full">{busy ? "Criando..." : "Criar usuário"}</Button></div>
        </form>
      )}

      {canSee && (
        <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
          <h2 className="p-4 font-semibold">Fichas de cadastro</h2>
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground"><tr><th className="p-3">Nome</th><th className="p-3">CPF</th><th className="p-3">Cargo</th><th className="p-3">Situação</th><th className="p-3">Acesso</th><th className="p-3"></th></tr></thead>
            <tbody>
              {(fichas.data ?? []).map((f) => (
                <tr key={f.id} className="border-t">
                  <td className="p-3 font-medium">{f.full_name}</td><td className="p-3">{f.cpf ?? "—"}</td><td className="p-3">{f.cargo ?? "—"}</td><td className="p-3">{f.situacao}</td>
                  <td className="p-3">{f.user_id ? "✓" : (me?.isMaster || me?.isRH) ? <button type="button" className="text-primary hover:underline" onClick={() => { setForm({ ...emptyForm, recordId: f.id, fullName: f.full_name, cargo: f.cargo ?? "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Criar acesso</button> : <span className="text-muted-foreground">sem acesso</span>}</td>
                  <td className="p-3"><Link to="/rh/ficha/$id" params={{ id: f.id }} className="text-primary hover:underline">Abrir ficha</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr><th className="p-3">Nome</th><th className="p-3">Cargo</th><th className="p-3">Supervisor</th><th className="p-3">Gestor</th><th className="p-3">Gestor responsável</th><th className="p-3">Rosto</th></tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="p-3">
                  <p className="font-medium">{p.full_name || "—"} {p.roles.includes("master") && <span className="ml-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">MASTER</span>}</p>
                  <p className="text-xs text-muted-foreground">{p.email}</p>
                </td>
                <td className="p-3"><CampoSalvar valor={p.cargo ?? ""} onSalvar={(v) => update(p.id, { cargo: v })} className={sel} /></td>
                {(["rh", "gestor"] as const).map((r) => (
                  <td key={r} className="p-3">
                    <input type="checkbox" className="h-4 w-4 accent-primary" disabled={!me?.isMaster || p.id === me?.id} checked={p.roles.includes(r)} onChange={(e) => toggleRole(p.id, r, e.target.checked)} />
                  </td>
                ))}
                <td className="p-3">
                  <SelectSalvar valor={p.manager_id ?? ""} onSalvar={(v) => update(p.id, { manager_id: v || null })} className={sel}>
                    <option value="">—</option>
                    {managers.filter((m) => m.id !== p.id).map((m) => <option key={m.id} value={m.id}>{m.full_name || m.email}</option>)}
                  </SelectSalvar>
                </td>
                <td className="p-3">{p.face_photo_path ? "✓" : <span className="text-muted-foreground">pendente</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
