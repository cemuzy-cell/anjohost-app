import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { KeyRound, Mail } from "lucide-react";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";
import { Label } from "@/modules/inventario/components/ui/label";
import { alterarMeuEmail } from "@/modules/inventario/lib/usuarios.functions";

export const Route = createFileRoute("/inventario/senha")({
  head: () => ({
    meta: [
      { title: "Minha conta — Anjo Host" },
      { name: "description", content: "Troque o seu e-mail e a sua senha de acesso ao app Anjo Host." },
      { property: "og:title", content: "Minha conta — Anjo Host" },
      { property: "og:description", content: "Troque o seu e-mail e a sua senha de acesso ao app Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <MinhaConta />
    </RequireAuth>
  ),
});

function MinhaConta() {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-sm space-y-6 px-4 py-10">
        <TrocarEmail />
        <TrocarSenha />
      </main>
    </div>
  );
}

function TrocarEmail() {
  const alterar = useServerFn(alterarMeuEmail);
  const [atual, setAtual] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAtual(data.user?.email ?? ""));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await alterar({ data: { email, senhaAtual: senha } });
      await supabase.auth.refreshSession();
      setAtual(email.trim().toLowerCase());
      setEmail("");
      setSenha("");
      toast.success("E-mail alterado. Use o novo e-mail para entrar.");
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-6">
      <h1 className="flex items-center gap-2 text-xl font-semibold">
        <Mail className="h-5 w-5 text-brand" /> Meu e-mail
      </h1>
      <p className="text-sm text-muted-foreground">
        E-mail atual: <span className="font-medium text-foreground">{atual || "…"}</span>
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="novo-email">Novo e-mail</Label>
        <Input id="novo-email" type="email" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="senha-atual">Senha atual (para confirmar)</Label>
        <Input id="senha-atual" type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Salvando…" : "Trocar e-mail"}
      </Button>
    </form>
  );
}

function TrocarSenha() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (nova !== conf) {
      toast.error("As senhas não conferem");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: nova, current_password: atual });
    setBusy(false);
    if (error) toast.error(mensagemErroSenha(error));
    else {
      toast.success("Senha alterada");
      setAtual("");
      setNova("");
      setConf("");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-6">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <KeyRound className="h-5 w-5 text-brand" /> Minha senha
      </h2>
      <div className="space-y-1.5">
        <Label htmlFor="senha-atual-pw">Senha atual</Label>
        <Input id="senha-atual-pw" type="password" autoComplete="current-password" required value={atual} onChange={(e) => setAtual(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="nova">Nova senha</Label>
        <Input id="nova" type="password" required minLength={8} value={nova} onChange={(e) => setNova(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="conf">Confirmar nova senha</Label>
        <Input id="conf" type="password" required minLength={8} value={conf} onChange={(e) => setConf(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? "Salvando…" : "Trocar senha"}
      </Button>
    </form>
  );
}

function mensagemErroSenha(error: { code?: string | undefined; message: string }) {
  const m = error.message.toLowerCase();
  if (error.code === "same_password" || m.includes("different")) return "A nova senha precisa ser diferente da atual";
  if (error.code === "weak_password" || m.includes("weak") || m.includes("pwned") || m.includes("leaked"))
    return "Senha muito fraca ou já vazada na internet. Escolha outra mais forte.";
  if (error.code === "current_password_mismatch" || error.code === "invalid_credentials" || m.includes("current password"))
    return "Senha atual incorreta";
  return "Não foi possível trocar a senha";
}
