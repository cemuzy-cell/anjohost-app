import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import { alterarMeuEmail, alterarMinhaSenha } from "@/modules/crm/lib/minha-conta.functions";

export const Route = createFileRoute("/crm/_authenticated/minha-senha")({
  head: () => ({
    meta: [
      { title: "Minha conta — Anjo Host CRM" },
      { name: "description", content: "Altere o seu e-mail e a sua senha de acesso ao CRM Anjo Host." },
      { property: "og:title", content: "Minha conta — Anjo Host CRM" },
      { property: "og:description", content: "Altere o seu e-mail e a sua senha de acesso ao CRM Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MinhaConta,
});

function MinhaConta() {
  const [emailAtual, setEmailAtual] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmailAtual(data.user?.email ?? ""));
  }, []);

  return (
    <div className="mx-auto max-w-md space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon"><Link to="/crm/leads"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="text-2xl font-semibold">Minha conta</h1>
      </div>
      <TrocarEmail emailAtual={emailAtual} onTrocado={setEmailAtual} />
      <TrocarSenha />
    </div>
  );
}

function TrocarEmail({ emailAtual, onTrocado }: { emailAtual: string; onTrocado: (e: string) => void }) {
  const alterar = useServerFn(alterarMeuEmail);
  const [email, setEmail] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await alterar({ data: { email, senhaAtual } });
      await supabase.auth.refreshSession();
      onTrocado(r.email);
      toast.success("E-mail alterado! Use o novo e-mail para entrar.");
      setEmail("");
      setSenhaAtual("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar o e-mail");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border p-5">
      <div>
        <h2 className="font-semibold">E-mail de acesso</h2>
        <p className="text-sm text-muted-foreground">Atual: {emailAtual || "—"}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="novo-email">Novo e-mail</Label>
        <Input id="novo-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="senha-email">Senha atual</Label>
        <Input id="senha-email" type="password" required autoComplete="current-password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Salvando..." : "Alterar e-mail"}</Button>
    </form>
  );
}

function TrocarSenha() {
  const alterarSenha = useServerFn(alterarMinhaSenha);
  const [atual, setAtual] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (senha !== confirma) { toast.error("As senhas não conferem"); return; }
    setLoading(true);
    try {
      await alterarSenha({ data: { senhaAtual: atual, novaSenha: senha } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar a senha");
      return;
    } finally {
      setLoading(false);
    }
    toast.success("Senha alterada!");
    setAtual("");
    setSenha("");
    setConfirma("");
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border p-5">
      <h2 className="font-semibold">Senha</h2>
      <div className="space-y-2">
        <Label htmlFor="s0">Senha atual</Label>
        <Input id="s0" type="password" required autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s1">Nova senha</Label>
        <Input id="s1" type="password" required minLength={6} autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="s2">Confirmar nova senha</Label>
        <Input id="s2" type="password" required minLength={6} autoComplete="new-password" value={confirma} onChange={(e) => setConfirma(e.target.value)} />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Salvando..." : "Alterar senha"}</Button>
    </form>
  );
}
