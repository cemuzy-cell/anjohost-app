import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Label } from "@/modules/atendimento/components/ui/label";

export const Route = createFileRoute("/atendimento/reset-password")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Nova senha · Anjo Host Atendimento" },
      { name: "description", content: "Defina uma nova senha de acesso ao atendimento Anjo Host." },
      { property: "og:title", content: "Nova senha · Anjo Host Atendimento" },
      { property: "og:description", content: "Defina uma nova senha de acesso ao atendimento Anjo Host." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha atualizada");
    navigate({ to: "/atendimento" });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <h1 className="text-2xl font-semibold">Nova senha</h1>
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            Abra esta página pelo link enviado ao seu e-mail.
          </p>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="pw">Nova senha</Label>
              <Input id="pw" type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              Salvar senha
            </Button>
          </>
        )}
      </form>
    </div>
  );
}
