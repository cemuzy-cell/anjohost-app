import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ModuleBar";
import { MODULES } from "@/lib/modules";
import { safeNext } from "@/lib/session";

type Mode = "entrar" | "criar" | "esqueci";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s["next"] === "string" ? { next: s["next"] as string } : {},
  head: () => ({ meta: [{ title: "Entrar · Anjo Host" }] }),
  component: LoginPage,
});

function LoginPage() {
  const { next } = Route.useSearch();
  const dest = safeNext(next);
  const [mode, setMode] = useState<Mode>("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) window.location.replace(dest);
    });
  }, [dest]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          toast.error(error.message.includes("confirm") ? "Confirme seu e-mail antes de entrar." : "E-mail ou senha incorretos.");
          return;
        }
        window.location.replace(dest);
      } else if (mode === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + "/login", data: { full_name: name.trim() } },
        });
        if (error) { toast.error(error.message); return; }
        if (data.session) { window.location.replace(dest); return; }
        setSent("Enviamos um link de confirmação para " + email.trim() + ". Depois de confirmar, peça ao administrador para liberar seus módulos.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + "/redefinir-senha",
        });
        if (error) { toast.error(error.message); return; }
        setSent("Se houver uma conta com " + email.trim() + ", você vai receber um link para criar uma nova senha.");
      }
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, [string, string]> = {
    entrar: ["Bem-vindo de volta", "Entre com seu e-mail e senha para acessar todos os módulos."],
    criar: ["Criar acesso", "Crie sua conta. O administrador libera os módulos da sua função."],
    esqueci: ["Recuperar senha", "Informe seu e-mail e enviaremos um link para criar uma nova senha."],
  };

  return (
    <div className="grid min-h-screen bg-[#F7F3EC] lg:grid-cols-[1.05fr_1fr]">
      {/* Painel da marca */}
      <aside className="relative hidden overflow-hidden bg-[#152E2B] text-[#F4EFE7] lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[#D3A85B]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-48 -left-24 h-[460px] w-[460px] rounded-full bg-[#4F7A73]/30 blur-3xl" />
        <div className="relative flex flex-1 flex-col px-14 py-12">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9 text-[#D3A85B]" />
            <span className="font-display text-2xl font-semibold tracking-tight">Anjo <span className="text-[#D3A85B]">Host</span></span>
          </div>
          <div className="my-auto max-w-lg py-16">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D3A85B]">Gestão de temporada</p>
            <h1 className="mt-4 font-display text-[44px] font-semibold leading-[1.08] tracking-tight">
              Toda a operação do seu imóvel em um só lugar.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-[#F4EFE7]/70">
              Reservas, limpezas, atendimento, equipe e proprietários. Um login, todos os módulos.
            </p>
            <div className="mt-10 grid grid-cols-3 gap-2.5">
              {MODULES.map((m) => (
                <div key={m.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[13px] text-[#F4EFE7]/85">
                  <m.icon className="h-4 w-4 shrink-0 text-[#D3A85B]" />
                  <span className="truncate">{m.short}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="text-xs text-[#F4EFE7]/45">© {new Date().getFullYear()} Anjo Host · anjohost.com.br</p>
        </div>
      </aside>

      {/* Formulario */}
      <main className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[400px]">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#152E2B]"><BrandMark className="h-7 w-7 text-[#D3A85B]" /></span>
            <span className="font-display text-2xl font-semibold tracking-tight text-[#152E2B]">Anjo <span className="text-[#B8893B]">Host</span></span>
          </div>

          <h2 className="font-display text-3xl font-semibold tracking-tight text-[#1A201E]">{titles[mode][0]}</h2>
          <p className="mt-2 text-sm text-[#6A6259]">{titles[mode][1]}</p>

          {sent ? (
            <div className="mt-8 rounded-2xl border border-[#D8CFC2] bg-white p-5 text-sm leading-relaxed text-[#1A201E] shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
              {sent}
              <button type="button" onClick={() => { setSent(null); setMode("entrar"); }} className="mt-4 block font-semibold text-[#1E3D3A] hover:underline">
                Voltar para o login
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-8 space-y-4">
              {mode === "criar" && (
                <Field label="Nome completo" htmlFor="nome">
                  <Input id="nome" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" className="h-11 bg-white" />
                </Field>
              )}
              <Field label="E-mail" htmlFor="email">
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="voce@exemplo.com" className="h-11 bg-white" />
              </Field>
              {mode !== "esqueci" && (
                <Field
                  label="Senha"
                  htmlFor="senha"
                  aside={mode === "entrar" ? (
                    <button type="button" onClick={() => setMode("esqueci")} className="text-xs font-medium text-[#1E3D3A] hover:underline">Esqueci a senha</button>
                  ) : null}
                >
                  <div className="relative">
                    <Input id="senha" type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
                      autoComplete={mode === "entrar" ? "current-password" : "new-password"} className="h-11 bg-white pr-11" />
                    <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#6A6259] hover:text-[#1A201E]">
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
              )}
              <button type="submit" disabled={busy}
                className="group mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3D3A] text-sm font-semibold text-[#F4EFE7] shadow-[0_10px_24px_-12px_rgb(30_61_58/0.7)] transition hover:bg-[#173230] disabled:opacity-60">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {mode === "entrar" ? "Entrar" : mode === "criar" ? "Criar conta" : "Enviar link"}
                {!busy && <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />}
              </button>
            </form>
          )}

          {!sent && (
            <p className="mt-8 text-center text-sm text-[#6A6259]">
              {mode === "entrar" ? (
                <>Ainda não tem acesso? <button type="button" onClick={() => setMode("criar")} className="font-semibold text-[#1E3D3A] hover:underline">Criar conta</button></>
              ) : (
                <>Já tem conta? <button type="button" onClick={() => setMode("entrar")} className="font-semibold text-[#1E3D3A] hover:underline">Entrar</button></>
              )}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

function Field({ label, htmlFor, aside, children }: { label: string; htmlFor: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={htmlFor} className="text-[13px] font-medium text-[#1A201E]">{label}</Label>
        {aside}
      </div>
      {children}
    </div>
  );
}
