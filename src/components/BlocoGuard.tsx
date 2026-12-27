import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { useAcesso, blocoLabel, type Bloco } from "@/lib/access";
import { moduleById } from "@/lib/modules";

/** Mostra o modulo so se o bloco dele estiver liberado para a pessoa no cliente atual. */
export function BlocoGuard({ modulo, children }: { modulo: string; children: ReactNode }) {
  const acesso = useAcesso();
  const mod = moduleById(modulo);
  if (!mod || !acesso) return <>{children}</>; // sem sessao: o proprio modulo leva ao login
  if (!acesso.cliente_id && !acesso.master) {
    return <Aviso titulo="Seu acesso ainda não foi liberado" texto="Peça ao administrador da sua empresa para incluir você na equipe do app." />;
  }
  if (mod.tipo && (acesso.tipo ?? "temporada") !== mod.tipo) {
    return <Aviso titulo={`${mod.title} não faz parte deste cliente`} texto={mod.tipo === "hotel" ? "Este módulo é para hotéis, pousadas e hostels. Marque o cliente como Hotel / Hostel no painel de clientes para usar." : "Este módulo é para gestão de aluguel por temporada com proprietários."} />;
  }
  if (!acesso.blocos.includes(mod.bloco)) {
    return (
      <Aviso
        titulo={`${mod.title} não está no seu acesso`}
        texto={`Este módulo faz parte do bloco ${blocoLabel(mod.bloco)}. Se a sua empresa já contrata esse bloco, peça ao administrador para liberar para você. Se não, ele faz parte do plano Completo.`}
      />
    );
  }
  return <>{children}</>;
}

/** Trava uma tela que depende de um bloco (ex.: os agentes de IA dentro de Reservas). */
export function BlocoRequerido({ bloco, titulo, children }: { bloco: Bloco; titulo: string; children: ReactNode }) {
  const acesso = useAcesso();
  if (!acesso || acesso.blocos.includes(bloco)) return <>{children}</>;
  return (
    <Aviso
      titulo={`${titulo} não está no seu plano`}
      texto={`Esta função faz parte do bloco ${blocoLabel(bloco)}, incluído no plano Completo. Fale com a Anjo Host para mudar de plano.`}
    />
  );
}

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center bg-background px-5">
      <div className="max-w-md rounded-2xl border border-border bg-white p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#1E3D3A]/[0.07] text-[#1E3D3A]">
          <Lock className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold text-[#1A201E]">{titulo}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#6A6259]">{texto}</p>
        <a href="/" className="mt-6 inline-flex h-10 items-center rounded-xl bg-[#1E3D3A] px-5 text-sm font-semibold text-[#F4EFE7] hover:bg-[#173230]">
          Voltar ao início
        </a>
      </div>
    </div>
  );
}
