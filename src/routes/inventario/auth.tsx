import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import logo from "@/assets/anjohost-logo.svg";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { useAuth } from "@/modules/inventario/lib/use-auth";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";
import { Label } from "@/modules/inventario/components/ui/label";

export const Route = createFileRoute("/inventario/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Anjo Host Acomodações" },
      { name: "description", content: "Acesso da equipe Anjo Host ao inventário de acomodações." },
      { property: "og:title", content: "Entrar — Anjo Host Acomodações" },
      { property: "og:description", content: "Acesso da equipe Anjo Host ao inventário de acomodações." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { session } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (session) navigate({ to: "/inventario" });
  }, [session, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error("E-mail ou senha incorretos");
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) toast.error(error.message);
      else toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail.");
    }
    setBusy(false);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ink px-4">
      <img src={logo} alt="Anjo Host" className="object-contain mb-8 h-24 w-auto" />
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-6 shadow-2xl">
        <h1 className="text-xl font-semibold">{mode === "in" ? "Entrar" : "Criar conta da equipe"}</h1>
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pw">Senha</Label>
          <Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {mode === "in" ? "Entrar" : "Criar conta"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">Acesso criado pelo administrador Anjo Host.</p>
      </form>
    </div>
  );
}
