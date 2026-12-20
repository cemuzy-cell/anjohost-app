import { createFileRoute, redirect } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ModuleBar } from "@/components/ModuleBar";
import { MODULES, type ModuleInfo } from "@/lib/modules";
import { useSessionUser } from "@/lib/session";

export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
  head: () => ({ meta: [{ title: "Início · Anjo Host" }] }),
  component: Hub,
});

const GROUPS: ModuleInfo["group"][] = ["Operação", "Comercial", "Gestão"];

function greeting() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

function Hub() {
  const { user } = useSessionUser();
  const first = user?.name.split(" ")[0] ?? "";
  const today = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date());

  return (
    <div className="min-h-screen bg-[#F7F3EC]">
      <ModuleBar current="" />

      <section className="relative overflow-hidden bg-[#152E2B] text-[#F4EFE7]">
        <div className="pointer-events-none absolute -right-32 -top-48 h-[420px] w-[420px] rounded-full bg-[#D3A85B]/10 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-10 sm:px-8">
          <p className="text-sm text-[#F4EFE7]/60">{today.charAt(0).toUpperCase() + today.slice(1)}</p>
          <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {greeting()}{first ? <>, <span className="text-[#D3A85B]">{first}</span></> : null}.
          </h1>
          <p className="mt-3 max-w-xl text-[15px] text-[#F4EFE7]/70">Escolha por onde começar. Você troca de módulo a qualquer momento pela barra de cima.</p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-10 px-5 py-10 sm:px-8">
        {GROUPS.map((g) => (
          <section key={g}>
            <h2 className="mb-3 pl-1 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#6A6259]">{g}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.filter((m) => m.group === g).map((m) => (
                <a
                  key={m.id}
                  href={m.home}
                  className="group relative flex items-start gap-4 rounded-2xl border border-[#E4DCCF] bg-white p-5 shadow-[0_1px_2px_rgb(26_32_30/0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#D3A85B]/70 hover:shadow-[0_18px_40px_-22px_rgb(30_61_58/0.45)]"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#1E3D3A]/[0.07] text-[#1E3D3A] transition group-hover:bg-[#1E3D3A] group-hover:text-[#D3A85B]">
                    <m.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[17px] font-semibold text-[#1A201E]">{m.title}</span>
                    <span className="mt-1 block text-sm leading-snug text-[#6A6259]">{m.description}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#B8893B] opacity-0 transition group-hover:opacity-100" />
                </a>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
