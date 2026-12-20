import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Label } from "@/modules/comissoes/components/ui/label";
import { roleLabel, useMe } from "@/modules/comissoes/lib/me";
import { authErrorMessage } from "@/modules/comissoes/lib/auth-errors";

export const Route = createFileRoute("/comissoes/_authenticated/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta — Anjo Host Commission" },
      { name: "description", content: "Altere seu e-mail e sua senha de acesso ao Anjo Host Commission." },
      { property: "og:title", content: "Minha conta — Anjo Host Commission" },
      { property: "og:description", content: "Altere seu e-mail e sua senha de acesso ao Anjo Host Commission." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Conta,
});

function ChangeEmail({ current }: { current: string }) {
  const [email, setEmail] = useState("");
  const m = useMutation({
    mutationFn: async () => {
      const next = email.trim();
      if (next.toLowerCase() === current.toLowerCase()) throw new Error("Esse já é o seu e-mail atual.");
      const { error } = await supabase.auth.updateUser(
        { email: next },
        { emailRedirectTo: `${window.location.origin}/comissoes/confirmar-email` },
      );
      if (error) throw new Error(authErrorMessage(error));
    },
    onSuccess: () => {
      toast.success("Enviamos um link para o e-mail atual e outro para o novo. Abra os dois para concluir a troca.", { duration: 8000 });
      setEmail("");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="space-y-4 rounded-2xl border bg-card p-6">
      <div>
        <h2 className="text-lg font-semibold">Alterar e-mail</h2>
        <p className="text-sm text-muted-foreground">E-mail atual: <span className="text-foreground">{current}</span></p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-email">Novo e-mail</Label>
        <Input id="new-email" type="email" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">
        Por segurança, enviamos um link para o e-mail atual e outro para o novo. A troca só vale depois de abrir os dois.
      </p>
      <Button type="submit" disabled={m.isPending}>{m.isPending ? "Enviando..." : "Salvar novo e-mail"}</Button>
    </form>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const m = useMutation({
    mutationFn: async () => {
      if (password !== confirm) throw new Error("As senhas não coincidem.");
      if (password === current) throw new Error("A nova senha precisa ser diferente da atual.");
      const { error } = await supabase.auth.updateUser({ password, current_password: current });
      if (error) throw new Error(authErrorMessage(error));
    },
    onSuccess: () => {
      toast.success("Senha alterada.");
      setCurrent("");
      setPassword("");
      setConfirm("");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); m.mutate(); }} className="space-y-4 rounded-2xl border bg-card p-6">
      <h2 className="text-lg font-semibold">Alterar senha</h2>
      <div className="space-y-2">
        <Label htmlFor="cur-pw">Senha atual</Label>
        <Input id="cur-pw" type="password" autoComplete="current-password" required maxLength={72} value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-pw">Nova senha</Label>
        <Input id="new-pw" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="new-pw2">Confirmar nova senha</Label>
        <Input id="new-pw2" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">
        Mínimo de 8 caracteres. Senhas muito comuns (ex.: 123456, senha123) não são aceitas.
      </p>
      <Button type="submit" disabled={m.isPending}>{m.isPending ? "Salvando..." : "Salvar nova senha"}</Button>
    </form>
  );
}

function Conta() {
  const { data: me } = useMe();
  if (!me) return null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Minha conta</h1>
        <p className="text-muted-foreground">
          {me.name} · <span className="text-primary">{roleLabel[me.role]}</span>
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <ChangeEmail current={me.email} />
        <ChangePassword />
      </div>
    </div>
  );
}
