import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import { SuhLogo } from "@/modules/operacao/components/brand";

export const Route = createFileRoute("/operacao/auth")({
  head: () => ({
    meta: [
      { title: "Entrar · Operação Dia e Noite" },
      { name: "description", content: "Acesso da equipe Anjo Host à central operacional." },
      { property: "og:title", content: "Entrar · Operação Dia e Noite" },
      { property: "og:description", content: "Acesso da equipe Anjo Host à central operacional." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const signInSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z.string().min(6, "Mínimo de 6 caracteres").max(72),
});
function AuthPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  async function onSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = signInSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos"); return; }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setLoading(false);
    if (error) {
      toast.error(
        error.message.includes("Email not confirmed")
          ? "Confirme seu e-mail antes de entrar."
          : "E-mail ou senha incorretos.",
      );
      return;
    }
    navigate({ to: "/operacao/painel", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background bg-gradient-hero px-4">
      <div className="w-full max-w-md animate-rise">
        <Link to="/operacao" className="mb-8 flex justify-center">
          <SuhLogo className="h-14" />
        </Link>
        <div className="rounded-2xl border bg-card p-6 shadow-card md:p-8">
          <h1 className="text-2xl font-bold">Operação Dia e Noite</h1>
          <p className="mt-1 text-sm text-muted-foreground">Acesso da equipe Anjo Host</p>

          <form onSubmit={onSignIn} className="mt-6 space-y-4">
            <Field label="E-mail" name="email" type="email" autoComplete="email" />
            <Field label="Senha" name="password" type="password" autoComplete="current-password" />
            <Button type="submit" variant="brand" className="h-11 w-full" disabled={loading}>
              {loading ? "Entrando…" : "Entrar"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Ainda não tem acesso? Peça ao Master da Anjo Host para criar o seu.
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  name,
  type = "text",
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} autoComplete={autoComplete} required className="h-11" />
    </div>
  );
}
