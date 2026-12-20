import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Label } from "@/modules/atendimento/components/ui/label";

export const Route = createFileRoute("/atendimento/auth")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Entrar · Anjo Host Atendimento" },
      { name: "description", content: "Acesso da equipe de atendimento Anjo Host." },
      { property: "og:title", content: "Entrar · Anjo Host Atendimento" },
      { property: "og:description", content: "Acesso da equipe de atendimento Anjo Host." },
    ],
  }),
  component: AuthPage,
});

type Mode = "entrar" | "criar" | "esqueci";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/atendimento" });
    });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/atendimento" });
      } else if (mode === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim() } },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/atendimento" });
        else setNotice("Enviamos um link de confirmação para o seu e-mail. Confirme para entrar.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/atendimento/reset-password`,
        });
        if (error) throw error;
        setNotice("Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Algo deu errado";
      toast.error(msg === "Invalid login credentials" ? "E-mail ou senha incorretos" : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-sidebar lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex">
        <img src={logo.url} alt="Anjo Host" className="object-contain h-14 w-auto self-start" />
        <div>
          <p className="font-display text-sm font-semibold tracking-[0.2em] text-primary uppercase">
            Anjo Host Atendimento
          </p>
          <h1 className="mt-4 max-w-md text-5xl leading-[1.05] font-semibold">
            Cada hóspede com um atendente. Cada resposta com um nome.
          </h1>
          <p className="mt-5 max-w-md text-muted-foreground">
            Airbnb, Booking e os dois WhatsApp da Anjo Host em um só lugar.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full border-[28px] border-primary/15" />
      </div>

      <div className="flex items-center justify-center bg-background px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <img src={logo.url} alt="Anjo Host" className="object-contain h-12 w-auto lg:hidden" />
          <div>
            <h2 className="text-2xl font-semibold">
              {mode === "entrar" ? "Entrar" : mode === "criar" ? "Criar conta" : "Recuperar senha"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "criar"
                ? "Novas contas precisam ser aprovadas pela Supervisão ou pelo Master."
                : "Acesso da equipe de atendimento."}
            </p>
          </div>

          {mode === "criar" && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Seu nome</Label>
              <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Como aparece para a equipe" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {mode !== "esqueci" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === "criar" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          )}

          {notice && <p className="rounded-lg bg-accent px-3 py-2 text-sm">{notice}</p>}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Aguarde…" : mode === "entrar" ? "Entrar" : mode === "criar" ? "Criar conta" : "Enviar link"}
          </Button>

          <div className="flex flex-wrap justify-between gap-2 text-sm">
            {mode === "entrar" ? (
              <>
                <button type="button" className="text-primary hover:underline" onClick={() => setMode("criar")}>
                  Criar conta
                </button>
                <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("esqueci")}>
                  Esqueci a senha
                </button>
              </>
            ) : (
              <button type="button" className="text-primary hover:underline" onClick={() => setMode("entrar")}>
                Já tenho conta
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
