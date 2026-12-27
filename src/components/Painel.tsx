import type { ReactNode } from "react";
import { ModuleBar } from "@/components/ModuleBar";
import { BLOCOS, type Bloco } from "@/lib/access";

/** Moldura das telas de administracao (clientes, acessos). */
export function Painel({ titulo, subtitulo, acoes, children }: { titulo: string; subtitulo?: ReactNode; acoes?: ReactNode; children: ReactNode }) {
  return (
    <div className="mod-painel min-h-screen bg-background">
      <ModuleBar current="" />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1A201E]">{titulo}</h1>
            {subtitulo && <p className="mt-1 text-sm text-[#6A6259]">{subtitulo}</p>}
          </div>
          {acoes}
        </div>
        {children}
      </main>
    </div>
  );
}

/** Seletor de blocos (botoes que ligam/desligam). */
export function BlocosPicker({ valor, opcoes, onChange, disabled }: { valor: Bloco[]; opcoes?: Bloco[]; onChange: (b: Bloco[]) => void; disabled?: boolean }) {
  const lista = BLOCOS.filter((b) => !opcoes || opcoes.includes(b.id));
  return (
    <div className="flex flex-wrap gap-1.5">
      {lista.map((b) => {
        const on = valor.includes(b.id);
        return (
          <button
            key={b.id}
            type="button"
            disabled={disabled}
            title={b.descricao}
            onClick={() => onChange(on ? valor.filter((x) => x !== b.id) : [...valor, b.id])}
            className={
              "rounded-full border px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60 " +
              (on ? "border-[#1E3D3A] bg-[#1E3D3A] text-[#F4EFE7]" : "border-[#D8CFC2] bg-white text-[#6A6259] hover:border-[#1E3D3A]/40")
            }
          >
            {b.label}
          </button>
        );
      })}
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-[#D8CFC2] bg-white/60 p-8 text-center text-sm text-[#6A6259]">{children}</div>;
}
