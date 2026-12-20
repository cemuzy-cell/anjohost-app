import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import logo from "@/assets/anjohost-logo.svg";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { lovable } from "@/modules/limpezas/integrations/lovable/index";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";

export const Route = createFileRoute("/limpezas/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Anjo Host" },
      { name: "description", content: "Acesse o app de gestão de limpezas da Anjo Host." },
      { property: "og:title", content: "Entrar — Anjo Host" },
      { property: "og:description", content: "Acesse o app de gestão de limpezas da Anjo Host." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  void setMode;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/limpezas/painel", replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) navigate({ to: "/limpezas/painel", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
        });
        if (error) throw error;
        toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail.");
        setMode("in");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/limpezas/limpezas/auth" });
    if (r.error) toast.error("Não foi possível entrar com Google.");
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="panel shadow-soft w-full max-w-sm p-8">
        <img src={logo} alt="Anjo Host" className="object-contain mx-auto h-20 w-auto" />
        <h1 className="mt-4 text-center text-2xl font-bold text-wine">
          {mode === "in" ? "Entrar" : "Criar conta"}
        </h1>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "up" && (
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>E-mail</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Senha</Label>
            <Input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" className="w-full rounded-full" disabled={busy}>
            {mode === "in" ? "Entrar" : "Criar conta"}
          </Button>
        </form>
        <Button variant="outline" className="mt-3 w-full rounded-full" onClick={google}>
          Continuar com Google
        </Button>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          Acesso apenas por convite da Anjo Host.
        </p>
        <div className="mt-4 rounded-xl bg-secondary p-3 text-center text-sm">
          É profissional?{" "}
          <Link to="/limpezas/cadastro" className="font-semibold text-wine underline">Cadastre-se aqui</Link>
          <div className="mt-1 text-xs text-muted-foreground">Manutenção, lavanderias, chaveiros, empresas e diaristas</div>
        </div>
      </div>
    </div>
  );
}
