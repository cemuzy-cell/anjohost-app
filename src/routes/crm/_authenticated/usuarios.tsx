import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import { alterarAcesso, alterarSupervisao, criarUsuario, listarUsuarios, meuPapel } from "@/modules/crm/lib/usuarios.functions";

export const Route = createFileRoute("/crm/_authenticated/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários — Anjo Host CRM" },
      { name: "description", content: "Gerencie os usuários da equipe Anjo Host." },
      { property: "og:title", content: "Usuários — Anjo Host CRM" },
      { property: "og:description", content: "Gerencie os usuários da equipe Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UsuariosPage,
});

function UsuariosPage() {
  const qc = useQueryClient();
  const listar = useServerFn(listarUsuarios);
  const criar = useServerFn(criarUsuario);
  const alterar = useServerFn(alterarAcesso);
  const papel = useServerFn(meuPapel);
  const sup = useServerFn(alterarSupervisao);
  const me = useQuery({ queryKey: ["meu-papel"], queryFn: () => papel() });
  const souMaster = me.data?.roles.includes("admin") ?? false;
  const mSup = useMutation({
    mutationFn: (v: { userId: string; supervisor: boolean }) => sup({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["usuarios"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });
  const q = useQuery({ queryKey: ["usuarios"], queryFn: () => listar(), retry: false });
  const [form, setForm] = useState({ nome: "", email: "", senha: "" });

  const mCriar = useMutation({
    mutationFn: () => criar({ data: form }),
    onSuccess: () => {
      toast.success("Usuário criado");
      setForm({ nome: "", email: "", senha: "" });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });
  const mAlterar = useMutation({
    mutationFn: (v: { userId: string; ativo: boolean }) => alterar({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["usuarios"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro"),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon"><Link to="/crm/leads"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="text-2xl font-semibold">Usuários</h1>
      </div>

      {q.isError ? (
        <p className="text-muted-foreground">Apenas master ou supervisão podem gerenciar usuários.</p>
      ) : (
        <>
          <form
            className="grid gap-4 rounded-xl border p-5 sm:grid-cols-3"
            onSubmit={(e) => { e.preventDefault(); mCriar.mutate(); }}
          >
            <div className="space-y-2"><Label>Nome</Label><Input required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div className="space-y-2"><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-2"><Label>Senha</Label><Input type="text" required minLength={6} value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} /></div>
            <Button type="submit" className="sm:col-span-3" disabled={mCriar.isPending}>{mCriar.isPending ? "Criando..." : "Criar usuário"}</Button>
          </form>

          <div className="divide-y rounded-xl border">
            {q.isLoading && <p className="p-4 text-sm text-muted-foreground">Carregando...</p>}
            {q.data?.map((u) => {
              const master = u.roles.includes("admin");
              const supervisor = u.roles.includes("supervisor");
              const ativo = master || supervisor || u.roles.includes("equipe");
              return (
                <div key={u.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{u.nome || u.email.split("@")[0]}</p>
                    <p className="text-sm text-muted-foreground">{u.email}</p>
                  </div>
                  {master ? (
                    <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">Master</span>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                    {supervisor && <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">Supervisão</span>}
                    {souMaster && (
                      <Button size="sm" variant="ghost" disabled={mSup.isPending}
                        onClick={() => mSup.mutate({ userId: u.id, supervisor: !supervisor })}>
                        {supervisor ? "Remover supervisão" : "Dar supervisão"}
                      </Button>
                    )}
                    {!supervisor && <Button size="sm" variant={ativo ? "outline" : "default"} disabled={mAlterar.isPending}
                      onClick={() => mAlterar.mutate({ userId: u.id, ativo: !ativo })}>
                      {ativo ? "Bloquear acesso" : "Liberar acesso"}
                    </Button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
