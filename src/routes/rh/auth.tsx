import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Logo } from "@/modules/rh/components/Logo";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Anjo Host ERP" },
      { name: "description", content: "Acesse o Anjo Host ERP." },
      { property: "og:title", content: "Entrar — Anjo Host ERP" },
      { property: "og:description", content: "Acesse o Anjo Host ERP." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/rh/painel" });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error("E-mail ou senha inválidos");
      return;
    }
    navigate({ to: "/rh/painel" });
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden items-center justify-center bg-brand md:flex">
        <Logo className="h-40" />
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div className="flex justify-center rounded-xl bg-brand py-6 md:hidden">
            <Logo className="h-16" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold">Bem-vindo de volta</h1>
            <p className="text-sm text-muted-foreground">Acesso liberado apenas para usuários criados pelo administrador.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pw">Senha</Label>
            <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Aguarde..." : "Entrar"}
          </Button>
        </form>
      </div>
    </div>
  );
}
