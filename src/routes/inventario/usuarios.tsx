import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { KeyRound, Shield, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { useMaster } from "@/modules/inventario/lib/use-master";
import { alterarSenha, criarUsuario, listarUsuarios, removerUsuario } from "@/modules/inventario/lib/usuarios.functions";

export const Route = createFileRoute("/inventario/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários — Anjo Host" },
      { name: "description", content: "Gestão dos usuários da equipe Anjo Host." },
      { property: "og:title", content: "Usuários — Anjo Host" },
      { property: "og:description", content: "Gestão dos usuários da equipe Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Usuarios />
    </RequireAuth>
  ),
});

function Usuarios() {
  const master = useMaster();
  const qc = useQueryClient();
  const listar = useServerFn(listarUsuarios);
  const criar = useServerFn(criarUsuario);
  const senhaFn = useServerFn(alterarSenha);
  const remover = useServerFn(removerUsuario);
  const { data = [], isLoading } = useQuery({ queryKey: ["usuarios"], queryFn: () => listar(), enabled: master });
  const [f, setF] = useState({ nome: "", email: "", senha: "", master: false });
  const [busy, setBusy] = useState(false);
  const inp = "w-full rounded-lg border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none";

  if (!master)
    return <div className="min-h-screen"><AppHeader /><p className="p-6 text-muted-foreground">Apenas o usuário master acessa esta página.</p></div>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await criar({ data: f });
      toast.success(`Usuário ${f.email} criado`);
      setF({ nome: "", email: "", senha: "", master: false });
      qc.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Usuários</h1>
          <p className="text-sm text-muted-foreground">Só o master cria acessos. Envie o e-mail e a senha para a pessoa entrar.</p>
        </div>

        <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
          <input className={inp} placeholder="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          <input className={inp} type="email" required placeholder="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <input className={inp} required minLength={8} placeholder="Senha (mín. 8 caracteres)" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.master} onChange={(e) => setF({ ...f, master: e.target.checked })} /> Também é master (pode criar usuários)
          </label>
          <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground hover:opacity-90 disabled:opacity-50 sm:col-span-2">
            <UserPlus className="h-4 w-4" /> Criar usuário
          </button>
        </form>

        <ul className="divide-y rounded-xl border bg-card">
          {isLoading && <li className="p-4 text-sm text-muted-foreground">Carregando…</li>}
          {data.map((u) => (
            <li key={u.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {u.nome || u.email}
                  {u.master && <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-xs text-brand-foreground"><Shield className="h-3 w-3" /> Master</span>}
                </p>
                <p className="text-xs text-muted-foreground">{u.email} · último acesso: {u.ultimo ? new Date(u.ultimo).toLocaleString(locale()) : "nunca"}</p>
              </div>
              <button
                title="Trocar senha"
                onClick={async () => {
                  const s = prompt(`Nova senha para ${u.email} (mín. 8 caracteres):`);
                  if (!s) return;
                  try { await senhaFn({ data: { id: u.id, senha: s } }); toast.success("Senha alterada"); } catch (err) { toast.error((err as Error).message); }
                }}
                className="rounded-full border p-2 hover:border-brand"
              ><KeyRound className="h-4 w-4" /></button>
              <button
                title="Remover"
                onClick={async () => {
                  if (!confirm(`Remover o acesso de ${u.email}?`)) return;
                  try { await remover({ data: { id: u.id } }); qc.invalidateQueries({ queryKey: ["usuarios"] }); toast.success("Removido"); } catch (err) { toast.error((err as Error).message); }
                }}
                className="rounded-full border p-2 text-destructive hover:border-destructive"
              ><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
