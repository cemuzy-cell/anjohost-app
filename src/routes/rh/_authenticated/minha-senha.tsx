import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";
import { useMe } from "@/modules/rh/hooks/use-me";
import { changeOwnEmail } from "@/modules/rh/lib/account.functions";

export const Route = createFileRoute("/rh/_authenticated/minha-senha")({
  head: () => ({ meta: [{ title: "Minha conta — Anjo Host ERP" }, { name: "description", content: "Altere seu e-mail e sua senha de acesso." }] }),
  component: Page,
});

function Page() {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-semibold">Minha conta</h1>
      <EmailForm />
      <PasswordForm />
    </div>
  );
}

function EmailForm() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await changeOwnEmail({ data: { newEmail: email, currentPassword: senha } });
      await supabase.auth.refreshSession();
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("E-mail alterado. Use o novo e-mail para entrar.");
      setEmail(""); setSenha("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar o e-mail.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Alterar e-mail</h2>
      <p className="text-sm text-muted-foreground">E-mail atual: <span className="font-medium text-foreground">{me?.email}</span></p>
      <div className="space-y-2"><Label>Novo e-mail</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="space-y-2"><Label>Senha atual</Label><Input type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
      <Button disabled={busy} className="w-full">{busy ? "Salvando..." : "Alterar e-mail"}</Button>
    </form>
  );
}

function PasswordForm() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (nova.length < 6) return void toast.error("A nova senha precisa ter pelo menos 6 caracteres.");
    if (nova !== conf) return void toast.error("As senhas não conferem.");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const check = await supabase.auth.signInWithPassword({ email: u.user?.email ?? "", password: atual });
    if (check.error) { setBusy(false); return void toast.error("Senha atual incorreta."); }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.auth.updateUser({ password: nova, current_password: atual } as any);
    setBusy(false);
    if (error) return void toast.error("Não foi possível alterar a senha.");
    toast.success("Senha alterada com sucesso.");
    setAtual(""); setNova(""); setConf("");
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Alterar senha</h2>
      <div className="space-y-2"><Label>Senha atual</Label><Input type="password" required value={atual} onChange={(e) => setAtual(e.target.value)} /></div>
      <div className="space-y-2"><Label>Nova senha</Label><Input type="password" required minLength={6} value={nova} onChange={(e) => setNova(e.target.value)} /></div>
      <div className="space-y-2"><Label>Confirmar nova senha</Label><Input type="password" required value={conf} onChange={(e) => setConf(e.target.value)} /></div>
      <Button disabled={busy} className="w-full">{busy ? "Salvando..." : "Alterar senha"}</Button>
    </form>
  );
}
