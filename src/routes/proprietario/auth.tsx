import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { toast } from "sonner";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export const Route = createFileRoute("/proprietario/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Anjo Host Investidor" },
      { name: "description", content: "Acesse o painel do investidor Anjo Host." },
      { property: "og:title", content: "Entrar — Anjo Host Investidor" },
      { property: "og:description", content: "Acesse o painel do investidor Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (error) return void toast.error("E-mail ou senha inválidos");
      navigate({ to: "/proprietario/painel" });
    } else {
      const { error } = await supabase.auth.signUp({
        email, password,
        options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
      });
      setLoading(false);
      if (error) return void toast.error(error.message);
      toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail.");
      setMode("in");
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden items-center justify-center bg-ink lg:flex">
        <img src={logo.url} alt="Anjo Host" className="object-contain w-72" />
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <img src={logo.url} alt="Anjo Host" className="object-contain mx-auto w-40 rounded-xl bg-ink p-4 lg:hidden" />
          <h1 className="text-3xl font-bold">{mode === "in" ? "Bem-vindo de volta" : "Criar acesso"}</h1>
          {mode === "up" && (
            <div className="space-y-2"><Label>Nome completo</Label><Input value={name} onChange={(e) => setName(e.target.value)} required /></div>
          )}
          <div className="space-y-2"><Label>E-mail</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="space-y-2"><Label>Senha</Label><Input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <Button type="submit" className="w-full" disabled={loading}>{mode === "in" ? "Entrar" : "Criar conta"}</Button>
          <Button asChild variant="outline" className="w-full"><Link to="/proprietario/demo">Entrar na demonstração</Link></Button>
          <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="w-full text-sm text-muted-foreground hover:text-foreground">
            {mode === "in" ? "Primeiro acesso? Criar conta" : "Já tenho conta"}
          </button>
        </form>
      </div>
    </main>
  );
}
