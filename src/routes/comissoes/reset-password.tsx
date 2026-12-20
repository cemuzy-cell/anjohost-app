import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { authErrorMessage } from "@/modules/comissoes/lib/auth-errors";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Label } from "@/modules/comissoes/components/ui/label";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export const Route = createFileRoute("/comissoes/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — Anjo Host Commission" },
      { name: "description", content: "Defina uma nova senha para acessar o Anjo Host Commission." },
      { property: "og:title", content: "Nova senha — Anjo Host Commission" },
      { property: "og:description", content: "Defina uma nova senha para acessar o Anjo Host Commission." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && window.location.hash.includes("type=recovery"))) setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => { if (s.session) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) { toast.error("As senhas não coincidem"); return; }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) { toast.error(authErrorMessage(error)); return; }
    toast.success("Senha definida! Você já está conectado.");
    navigate({ to: "/comissoes/painel" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4" style={{ backgroundImage: "var(--gradient-glow)" }}>
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-8">
        <div className="flex flex-col items-center gap-2">
          <img src={logo.url} alt="Anjo Host" className="object-contain h-20 w-20 rounded-xl" />
          <h1 className="text-xl font-semibold">Definir nova senha</h1>
          <p className="text-center text-sm text-muted-foreground">
            {ready ? "Escolha sua nova senha." : "Abra esta página pelo link enviado ao seu e-mail."}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw">Nova senha</Label>
          <Input id="pw" type="password" minLength={6} required disabled={!ready} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pw2">Confirmar senha</Label>
          <Input id="pw2" type="password" minLength={6} required disabled={!ready} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={!ready || loading}>
          {loading ? "Salvando..." : "Salvar nova senha"}
        </Button>
      </form>
    </main>
  );
}
