import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/ModuleBar";
import { safeNext, signOutEverywhere } from "@/lib/session";
import { registrarUso, situacaoDoisFatores } from "@/lib/historico";

export const Route = createFileRoute("/dois-fatores")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" ? { next: s["next"] as string } : {},
  head: () => ({ meta: [{ title: "Verificação em duas etapas · Anjo Host" }] }),
  component: DoisFatores,
});

type Etapa = "carregando" | "cadastrar" | "verificar";

function DoisFatores() {
  const { next } = Route.useSearch();
  const dest = safeNext(next);
  const [etapa, setEtapa] = useState<Etapa>("carregando");
  const [qr, setQr] = useState<string | null>(null);
  const [segredo, setSegredo] = useState<string | null>(null);
  const [fatorId, setFatorId] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void (async () => {
      const s = await situacaoDoisFatores();
      if (s === "sem-sessao") return window.location.replace("/login?next=" + encodeURIComponent(dest));
      if (s === "ok") return window.location.replace(dest);
      if (s === "verificar") {
        const { data } = await supabase.auth.mfa.listFactors();
        const f = data?.totp?.find((x) => x.status === "verified");
        setFatorId(f?.id ?? null);
        setEtapa("verificar");
        return;
      }
      // cadastro: limpa tentativas antigas nao concluidas e gera um QR novo
      const { data: lista } = await supabase.auth.mfa.listFactors();
      for (const f of lista?.all ?? []) if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Anjo Host " + new Date().toISOString().slice(0, 10) });
      if (error || !data) {
        toast.error("Não foi possível iniciar a verificação em duas etapas. Tente de novo.");
        return;
      }
      setFatorId(data.id);
      setQr(data.totp.qr_code);
      setSegredo(data.totp.secret);
      setEtapa("cadastrar");
    })();
  }, [dest]);

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (!fatorId) return;
    setOcupado(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo.replace(/\D/g, "") });
      if (error) {
        toast.error("Código inválido. Confira o horário do celular e digite o código atual.");
        void registrarUso(etapa === "cadastrar" ? "2fa:cadastro_falhou" : "2fa:codigo_errado");
        return;
      }
      await registrarUso(etapa === "cadastrar" ? "2fa:ativado" : "2fa:verificado");
      window.location.replace(dest);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#152E2B]"><BrandMark className="h-7 w-7 text-[#D3A85B]" /></span>
          <span className="font-display text-2xl font-semibold tracking-tight text-[#152E2B]">Anjo <span className="text-[#B8893B]">Host</span></span>
        </div>

        {etapa === "carregando" && <Loader2 className="h-6 w-6 animate-spin text-[#1E3D3A]" />}

        {etapa !== "carregando" && (
          <>
            <h1 className="flex items-center gap-2 font-display text-3xl font-medium tracking-tight text-[#1A201E]">
              <ShieldCheck className="h-7 w-7 text-[#B8893B]" /> Verificação em duas etapas
            </h1>
            {etapa === "cadastrar" ? (
              <div className="mt-3 space-y-3 text-sm text-[#4A4540]">
                <p>Para proteger sua conta, o acesso ao Anjo Host agora pede um código do celular além da senha.</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Instale um app autenticador: Google Authenticator, Microsoft Authenticator ou Authy.</li>
                  <li>No app, toque em <b>+</b> e leia o QR code abaixo.</li>
                  <li>Digite o código de 6 dígitos que aparecer.</li>
                </ol>
                {qr && <img src={qr} alt="QR code para o app autenticador" className="mx-auto h-48 w-48 rounded-xl border border-[#D8CFC2] bg-white p-2" />}
                {segredo && (
                  <p className="text-center text-xs text-[#6A6259]">
                    Sem câmera? Digite esta chave no app: <code className="select-all break-all font-mono text-[#1A201E]">{segredo}</code>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 flex items-start gap-2 text-sm text-[#4A4540]">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> Abra o app autenticador no celular e digite o código de 6 dígitos do Anjo Host.
              </p>
            )}

            <form onSubmit={confirmar} className="mt-6 space-y-3">
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                placeholder="000000"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                className="h-12 text-center font-mono text-2xl tracking-[0.5em]"
              />
              <Button type="submit" className="h-11 w-full" disabled={ocupado || codigo.length !== 6}>
                {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : etapa === "cadastrar" ? "Ativar e entrar" : "Entrar"}
              </Button>
            </form>
            <button type="button" onClick={() => void signOutEverywhere()} className="mt-6 text-xs text-[#6A6259] underline">
              Sair e entrar com outra conta
            </button>
          </>
        )}
      </div>
    </div>
  );
}
