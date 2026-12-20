import { Link } from "@tanstack/react-router";
import { MODULES } from "@/lib/modules";

/** Barra fina no topo de todos os modulos: marca Anjo Host + troca de modulo. */
export function ModuleBar({ current }: { current: string }) {
  return (
    <div className="sticky top-0 z-50 flex h-11 items-center gap-3 border-b border-black/10 bg-[#173230] px-3 text-[#F4EFE7] print:hidden">
      <Link to="/" className="shrink-0 font-display text-base font-semibold tracking-tight">
        Anjo <span className="text-[#D3A85B]">Host</span>
      </Link>
      <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        {MODULES.map((m) => (
          <a
            key={m.id}
            href={`/${m.id}`}
            className={
              "whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition " +
              (m.id === current
                ? "bg-[#F4EFE7] text-[#173230]"
                : "text-[#F4EFE7]/80 hover:bg-white/10 hover:text-[#F4EFE7]")
            }
          >
            {m.title}
          </a>
        ))}
      </nav>
    </div>
  );
}
