import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ModuleBar";

export const Route = createFileRoute("/redefinir-senha")({
  ssr: false,
  head: () => ({ meta: [{ title: "Nova senha · Anjo Host" }] }),
  component: ResetPage,
});

function ResetPage() {
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev === "PASSWORD_RECOVERY" || s) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) { toast.error("As senhas não conferem."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Senha atualizada.");
    window.location.replace("/");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="w-full max-w-[400px]">
        <div className="mb-10 flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#152E2B]"><BrandMark className="h-7 w-7 text-[#D3A85B]" /></span>
          <span className="font-display text-2xl font-semibold tracking-tight text-[#152E2B]">Anjo <span className="text-[#B8893B]">Host</span></span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Criar nova senha</h1>
        {!ready ? (
          <p className="mt-3 text-sm text-[#6A6259]">Abrindo o link de recuperação… Se nada acontecer, peça um novo link na tela de login.</p>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="p1">Nova senha</Label>
              <Input id="p1" type="password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" className="h-11 bg-white" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p2">Repita a senha</Label>
              <Input id="p2" type="password" minLength={6} required value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" className="h-11 bg-white" />
            </div>
            <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3D3A] text-sm font-semibold text-[#F4EFE7] transition hover:bg-[#173230] disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Salvar senha
            </button>
          </form>
        )}
        <a href="/login" className="mt-8 block text-sm font-medium text-[#1E3D3A] hover:underline">Voltar para o login</a>
      </div>
    </div>
  );
}
