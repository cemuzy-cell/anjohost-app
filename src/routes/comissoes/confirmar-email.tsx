import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export const Route = createFileRoute("/comissoes/confirmar-email")({
  head: () => ({
    meta: [
      { title: "Confirmar e-mail — Anjo Host Commission" },
      { name: "description", content: "Confirmação da troca de e-mail no Anjo Host Commission." },
      { property: "og:title", content: "Confirmar e-mail — Anjo Host Commission" },
      { property: "og:description", content: "Confirmação da troca de e-mail no Anjo Host Commission." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConfirmarEmail,
});

type State =
  | { kind: "loading" }
  | { kind: "half" }
  | { kind: "done"; email: string }
  | { kind: "signin" }
  | { kind: "error"; text: string };

function ConfirmarEmail() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const errCode = params.get("error_code") ?? query.get("error_code");
    if (errCode || params.get("error") || query.get("error")) {
      setState({
        kind: "error",
        text:
          errCode === "otp_expired"
            ? "Este link já foi usado ou expirou. Peça a troca de e-mail de novo em Minha conta."
            : "Não foi possível confirmar este link. Peça a troca de e-mail de novo em Minha conta.",
      });
      return;
    }
    if (params.get("message")) {
      setState({ kind: "half" });
      return;
    }
    let cancelled = false;
    // Give the sign-in client a moment to read any session from the link.
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      const u = data.user;
      if (!u) setState({ kind: "signin" });
      else if (u.new_email) setState({ kind: "half" });
      else setState({ kind: "done", email: u.email ?? "" });
    }, 600);
    return () => { cancelled = true; clearTimeout(t); };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center px-4" style={{ backgroundImage: "var(--gradient-glow)" }}>
      <div className="w-full max-w-sm space-y-5 rounded-2xl border bg-card p-8 text-center">
        <img src={logo.url} alt="Anjo Host" className="object-contain mx-auto h-20 w-20 rounded-xl" />
        {state.kind === "loading" && <p className="text-muted-foreground">Confirmando...</p>}
        {state.kind === "half" && (
          <>
            <h1 className="text-xl font-semibold">Falta só mais um passo</h1>
            <p className="text-sm text-muted-foreground">
              Este link foi confirmado. Agora abra o link que enviamos para o <strong className="text-foreground">outro e-mail</strong> (o antigo ou o novo) para concluir a troca.
            </p>
          </>
        )}
        {state.kind === "done" && (
          <>
            <h1 className="text-xl font-semibold">E-mail alterado</h1>
            <p className="text-sm text-muted-foreground">
              Seu e-mail agora é <span className="text-foreground">{state.email}</span>.
            </p>
            <Button asChild className="w-full"><Link to="/comissoes/painel">Ir para o painel</Link></Button>
          </>
        )}
        {state.kind === "signin" && (
          <>
            <h1 className="text-xl font-semibold">Link confirmado</h1>
            <p className="text-sm text-muted-foreground">
              Se você já abriu os dois links (e-mail antigo e novo), entre usando o novo e-mail.
            </p>
            <Button asChild className="w-full"><Link to="/comissoes/auth">Entrar</Link></Button>
          </>
        )}
        {state.kind === "error" && (
          <>
            <h1 className="text-xl font-semibold">Link inválido</h1>
            <p className="text-sm text-muted-foreground">{state.text}</p>
            <Button asChild variant="outline" className="w-full"><Link to="/comissoes/conta">Minha conta</Link></Button>
          </>
        )}
      </div>
    </main>
  );
}
