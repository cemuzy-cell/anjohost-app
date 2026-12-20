import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/comissoes/components/ui/select";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/comissoes/components/ui/dialog";
import { roleLabel, useMe, type Role } from "@/modules/comissoes/lib/me";
import { createTeamMember, setMemberPassword } from "@/modules/comissoes/lib/team.functions";

function SendResetLink({ email, name }: { email: string; name: string }) {
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/comissoes/reset-password`,
      });
      if (error) throw error;
    },
    onSuccess: () => toast.success(`Link de senha enviado para ${name}`),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button variant="outline" size="sm" disabled={m.isPending || !email} onClick={() => m.mutate()}>
      {m.isPending ? "Enviando..." : "Reenviar link de senha"}
    </Button>
  );
}

function ChangePassword({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const m = useMutation({
    mutationFn: () => setMemberPassword({ data: { user_id: userId, password } }),
    onSuccess: () => {
      toast.success(`Senha de ${name} alterada`);
      setPassword("");
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setPassword(""); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">Alterar senha</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nova senha para {name}</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Nova senha (mín. 6)"
            type="text"
            minLength={6}
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Envie a nova senha para a pessoa. Ela já pode entrar com ela.</p>
          <DialogFooter>
            <Button type="submit" disabled={m.isPending}>{m.isPending ? "Salvando..." : "Salvar senha"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewMember({ isMaster, onDone }: { isMaster: boolean; onDone: () => void }) {
  const [f, setF] = useState({ full_name: "", email: "", password: "", role: "operador" as Role });
  const m = useMutation({
    mutationFn: () => createTeamMember({ data: f }),
    onSuccess: () => {
      toast.success("Acesso criado");
      setF({ full_name: "", email: "", password: "", role: "operador" });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form
      className="grid gap-3 rounded-2xl border bg-card p-4 md:grid-cols-5"
      onSubmit={(e) => { e.preventDefault(); m.mutate(); }}
    >
      <Input placeholder="Nome" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
      <Input placeholder="E-mail" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <Input placeholder="Senha (mín. 6)" type="text" minLength={6} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      <Select value={f.role} onValueChange={(v) => setF({ ...f, role: v as Role })} disabled={!isMaster}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="operador">Operador</SelectItem>
                    <SelectItem value="closer">Closer</SelectItem>
          {isMaster && <SelectItem value="supervisor">Supervisor</SelectItem>}
          {isMaster && <SelectItem value="master">Master</SelectItem>}
        </SelectContent>
      </Select>
      <Button type="submit" disabled={m.isPending}>{m.isPending ? "Criando..." : "Criar acesso"}</Button>
    </form>
  );
}

export const Route = createFileRoute("/comissoes/_authenticated/equipe")({
  head: () => ({ meta: [{ title: "Equipe — Anjo Host Commission" }] }),
  component: Equipe,
});

function Equipe() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const team = useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const [{ data: p }, { data: r }] = await Promise.all([
        supabase.from("profiles").select("*").order("full_name"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      return (p ?? []).map((x) => {
        const rs = (r ?? []).filter((y) => y.user_id === x.id).map((y) => y.role as Role);
        const role: Role = rs.includes("master") ? "master" : rs.includes("supervisor") ? "supervisor" : rs.includes("closer") ? "closer" : "operador";
        return { ...x, role };
      });
    },
  });

  const setRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: Role }) => {
      const del = await supabase.from("user_roles").delete().eq("user_id", id);
      if (del.error) throw del.error;
      const ins = await supabase.from("user_roles").insert({ user_id: id, role });
      if (ins.error) throw ins.error;
    },
    onSuccess: () => { toast.success("Perfil atualizado"); qc.invalidateQueries({ queryKey: ["team"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me && (me.role === "operador" || me.role === "closer")) return <p className="text-muted-foreground">Somente Master e Supervisores gerenciam a equipe.</p>;
  const isMaster = me?.role === "master";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Equipe</h1>
        <p className="text-muted-foreground">
          {isMaster ? "Crie acessos e defina o perfil de cada pessoa." : "Crie acessos para novos operadores e closers."}
        </p>
      </div>
      <NewMember isMaster={isMaster} onDone={() => qc.invalidateQueries({ queryKey: ["team"] })} />
      <div className="divide-y rounded-2xl border bg-card">
        {team.data?.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-4 p-4">
            <div className="flex-1">
              <div className="font-medium">{u.full_name}</div>
              <div className="text-xs text-muted-foreground">{u.email}</div>
            </div>
            {isMaster && u.email && <SendResetLink email={u.email} name={u.full_name || u.email} />}
            {isMaster && <ChangePassword userId={u.id} name={u.full_name || u.email || ""} />}
            {!isMaster ? null : u.id === me?.id ? (
              <span className="text-sm text-primary">{roleLabel[u.role]} (você)</span>
            ) : (
              <div className="w-44">
                <Select value={u.role} onValueChange={(v) => setRole.mutate({ id: u.id, role: v as Role })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="operador">Operador</SelectItem>
                    <SelectItem value="closer">Closer</SelectItem>
                    <SelectItem value="supervisor">Supervisor</SelectItem>
                    <SelectItem value="master">Master</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
