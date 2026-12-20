import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMe } from "@/modules/limpezas/lib/app";
import { changeMyEmail } from "@/modules/limpezas/lib/users.functions";

export const Route = createFileRoute("/limpezas/_authenticated/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta — Anjo Host" },
      { name: "description", content: "Altere seu e-mail, senha e telefone na Anjo Host." },
      { property: "og:title", content: "Minha conta — Anjo Host" },
      { property: "og:description", content: "Altere seu e-mail, senha e telefone na Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Conta,
});

function MyData() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [phone, setPhone] = useState<string | null>(null);
  const value = phone ?? me?.profile?.phone ?? "";
  async function save() {
    if (!me) return;
    const { error } = await supabase.from("profiles").update({ phone: value || null }).eq("id", me.user.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Telefone salvo");
    qc.invalidateQueries({ queryKey: ["me"] });
  }
  return (
    <div className="panel mb-6 max-w-md space-y-3 p-6">
      <span className="eyebrow">Meus dados</span>
      <p className="text-sm"><span className="text-muted-foreground">Nome:</span> <b>{me?.profile?.full_name ?? "—"}</b></p>
      <p className="text-sm"><span className="text-muted-foreground">E-mail:</span> <b>{me?.user.email ?? "—"}</b></p>
      <div className="space-y-1.5">
        <Label>Telefone cadastrado</Label>
        <div className="flex gap-2">
          <Input value={value} placeholder="Nenhum número cadastrado" onChange={(e) => setPhone(e.target.value)} />
          <Button type="button" className="rounded-full" onClick={save}>Salvar</Button>
        </div>
      </div>
    </div>
  );
}

function ChangeEmail() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const change = useServerFn(changeMyEmail);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (me?.preview) { toast.error("Modo visualização: nada é salvo."); return; }
    setBusy(true);
    try {
      await change({ data: { email, password: pw } });
      await supabase.auth.refreshSession();
      toast.success("E-mail alterado! Use o novo e-mail para entrar.");
      setEmail(""); setPw("");
      qc.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao trocar o e-mail");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel mb-6 max-w-md space-y-4 p-6">
      <span className="eyebrow">Trocar meu e-mail</span>
      <p className="text-sm text-muted-foreground">E-mail atual: <b className="text-foreground">{me?.user.email ?? "—"}</b></p>
      <div className="space-y-1.5"><Label>Novo e-mail</Label><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="space-y-1.5"><Label>Senha atual (para confirmar)</Label><Input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <Button type="submit" className="w-full rounded-full" disabled={busy}>{busy ? "Salvando…" : "Salvar novo e-mail"}</Button>
    </form>
  );
}

function Conta() {
  const { data: me } = useMe();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (me?.preview) { toast.error("Modo visualização: nada é salvo."); return; }
    if (pw !== pw2) { toast.error("As senhas novas não são iguais."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: current } as { password: string });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Senha alterada!");
    setCurrent(""); setPw(""); setPw2("");
  }

  return (
    <>
      <PageHeader eyebrow="Minha conta" title="Minha conta" />
      <MyData />
      <ChangeEmail />
      <form onSubmit={submit} className="panel max-w-md space-y-4 p-6">
        <span className="eyebrow">Trocar minha senha</span>
        <div className="space-y-1.5"><Label>Senha atual</Label><Input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Nova senha</Label><Input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Repita a nova senha</Label><Input type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        <Button type="submit" className="w-full rounded-full" disabled={busy}>{busy ? "Salvando…" : "Salvar nova senha"}</Button>
      </form>
    </>
  );
}
