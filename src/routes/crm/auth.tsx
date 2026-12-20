import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import logo from "@/assets/anjohost-logo.svg";

export const Route = createFileRoute("/crm/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Anjo Host CRM" },
      { name: "description", content: "Acesse o CRM de leads da Anjo Host." },
      { property: "og:title", content: "Entrar — Anjo Host CRM" },
      { property: "og:description", content: "Acesse o CRM de leads da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/crm/leads", replace: true });
    });
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/crm/leads", replace: true });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/crm/leads", replace: true });
        else {
          toast.success("Conta criada! Confirme pelo link enviado ao seu email.");
          setMode("in");
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível entrar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-brand-dark p-12 text-brand-dark-foreground lg:flex">
        <img src={logo} alt="Anjo Host" className="object-contain w-40" />
        <div>
          <h1 className="text-4xl font-semibold leading-tight">
            Cada imóvel captado<br />começa com um <span className="text-primary">bom lead.</span>
          </h1>
          <p className="mt-4 max-w-md text-brand-dark-foreground/60">
            Organize proprietários, anúncios e conclusões de temporada e venda em um só lugar.
          </p>
        </div>
        <p className="text-xs text-brand-dark-foreground/40">Anjo Host Consultoria</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div className="mb-8 lg:hidden rounded-xl bg-brand-dark p-4">
            <img src={logo} alt="Anjo Host" className="object-contain mx-auto w-28" />
          </div>
          <div>
            <h2 className="text-2xl font-semibold">{mode === "in" ? "Entrar" : "Criar conta"}</h2>
            <p className="text-sm text-muted-foreground">Acesso da equipe Anjo Host</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Aguarde..." : mode === "in" ? "Entrar" : "Criar conta"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">Novos acessos são criados pelo master.</p>
        </form>
      </div>
    </div>
  );
}
