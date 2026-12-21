import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Building2, Check, ChevronDown, Languages, LayoutGrid, LogOut, ShieldCheck, Users, MessageCircle, Inbox } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MODULES, moduleById } from "@/lib/modules";
import { initials, signOutEverywhere, useSessionUser } from "@/lib/session";
import { listarClientes, trocarCliente, useAcesso, type Cliente } from "@/lib/access";
import { escolherIdioma, idioma, IDIOMAS, type Idioma } from "@/lib/i18n";

export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 96" aria-hidden className={className}>
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="48" cy="28" r="11" />
        <path d="M48 41c-14 0-21 11-21 24h42c0-13-7-24-21-24z" />
        <path d="M27 56c-11-2-17-11-17-21 8 1 14 6 17 12M69 56c11-2 17-11 17-21-8 1-14 6-17 12" />
      </g>
    </svg>
  );
}

/** Barra unica do app: marca, troca de modulo e conta. Aparece em todas as telas logadas. */
export function ModuleBar({ current }: { current: string }) {
  const { user } = useSessionUser();
  const acesso = useAcesso();
  const mod = moduleById(current);
  const Icon = mod?.icon ?? LayoutGrid;
  const visiveis = acesso ? MODULES.filter((m) => acesso.blocos.includes(m.bloco)) : MODULES;
  const [clientes, setClientes] = useState<Cliente[]>([]);
  useEffect(() => {
    if (acesso?.cliente_id) void listarClientes().then(setClientes).catch(() => setClientes([]));
  }, [acesso?.cliente_id]);
  const podeTrocar = clientes.length > 1;

  return (
    <header className="app-topbar sticky top-0 z-50 bg-[#152E2B] shadow-[inset_0_-1px_0_rgb(255_255_255/0.08)] text-[#F4EFE7] print:hidden">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 transition hover:bg-white/5">
          <BrandMark className="h-7 w-7 text-[#D3A85B]" />
          <span className="font-display text-[17px] font-semibold tracking-tight">
            Anjo <span className="text-[#D3A85B]">Host</span>
          </span>
        </Link>

        {acesso?.cliente_nome && (acesso.master || clientes.length > 1) && (
          <span className="hidden max-w-[160px] truncate rounded-md bg-white/[0.08] px-2 py-1 text-[11px] font-medium text-[#F4EFE7]/80 xl:inline" title="Cliente atual">
            {acesso.cliente_nome}
          </span>
        )}
        <span className="mx-1 hidden h-6 w-px bg-white/15 sm:block" />

        {/* Celular: seletor de modulo */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium outline-none transition hover:bg-white/10 lg:hidden">
            <Icon className="h-4 w-4 shrink-0 text-[#D3A85B]" />
            <span className="truncate">{mod?.title ?? "Início"}</span>
            <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuItem asChild>
              <a href="/" className="gap-2"><LayoutGrid className="h-4 w-4" /> Início</a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {visiveis.map((m) => (
              <DropdownMenuItem key={m.id} asChild>
                <a href={m.home} className={"gap-2 " + (m.id === current ? "font-semibold" : "")}>
                  <m.icon className="h-4 w-4" /> {m.title}
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Computador: abas dos modulos */}
        <nav className="hidden min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] lg:flex">
          {visiveis.map((m) => {
            const active = m.id === current;
            return (
              <a
                key={m.id}
                href={m.home}
                title={m.title}
                className={
                  "group relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition " +
                  (active ? "bg-white/[0.12] text-white" : "text-[#F4EFE7]/70 hover:bg-white/[0.06] hover:text-white")
                }
              >
                <m.icon className={"h-4 w-4 " + (active ? "text-[#D3A85B]" : "opacity-70 group-hover:opacity-100")} />
                {m.short}
                {active && <span className="absolute inset-x-2.5 -bottom-[11px] h-0.5 rounded-full bg-[#D3A85B]" />}
              </a>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 outline-none transition hover:bg-white/10">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#D3A85B] text-xs font-semibold text-[#152E2B]">
                {user ? initials(user.name) : "·"}
              </span>
              <span className="hidden max-w-[140px] truncate text-sm font-medium xl:block">{user?.name ?? ""}</span>
              <ChevronDown className="hidden h-4 w-4 opacity-60 xl:block" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <div className="truncate text-sm font-semibold">{user?.name ?? "Conta"}</div>
                <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
                {acesso?.cliente_nome && (
                  <div className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-[#1E3D3A]">
                    <Building2 className="h-3.5 w-3.5 shrink-0" /> {acesso.cliente_nome}
                  </div>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href="/" className="gap-2"><LayoutGrid className="h-4 w-4" /> Todos os módulos</a>
              </DropdownMenuItem>
              {acesso?.papel === "admin" && (
                <DropdownMenuItem asChild>
                  <a href="/acessos" className="gap-2"><Users className="h-4 w-4" /> Acessos da equipe</a>
                </DropdownMenuItem>
              )}
              {acesso?.master && (
                <DropdownMenuItem asChild>
                  <a href="/clientes" className="gap-2"><ShieldCheck className="h-4 w-4" /> Painel de clientes</a>
                </DropdownMenuItem>
              )}
              {acesso?.master && (
                <DropdownMenuItem asChild>
                  <a href="/clientes?aba=leads" className="gap-2"><Inbox className="h-4 w-4" /> Contatos do site</a>
                </DropdownMenuItem>
              )}
              {acesso?.master && (
                <DropdownMenuItem asChild>
                  <a href="/vendas" className="gap-2"><MessageCircle className="h-4 w-4" /> WhatsApp de vendas</a>
                </DropdownMenuItem>
              )}
              {podeTrocar && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Trocar de cliente</DropdownMenuLabel>
                  <div className="max-h-56 overflow-y-auto">
                    {clientes.map((c) => (
                      <DropdownMenuItem key={c.id} onSelect={() => c.id !== acesso?.cliente_id && void trocarCliente(c.id)} className="gap-2">
                        <span className="w-4">{c.id === acesso?.cliente_id && <Check className="h-4 w-4 text-[#1E3D3A]" />}</span>
                        <span className="truncate">{c.nome}</span>
                        {!c.ativo && <span className="ml-auto text-[10px] text-muted-foreground">inativo</span>}
                      </DropdownMenuItem>
                    ))}
                  </div>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                <Languages className="h-3.5 w-3.5" /> Idioma
              </DropdownMenuLabel>
              {(Object.keys(IDIOMAS) as Idioma[]).map((i) => (
                <DropdownMenuItem key={i} onSelect={() => i !== idioma() && escolherIdioma(i)} className="gap-2" data-no-translate>
                  <span className="w-4">{i === idioma() && <Check className="h-4 w-4 text-[#1E3D3A]" />}</span>
                  {IDIOMAS[i]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOutEverywhere()} className="gap-2 text-destructive focus:text-destructive">
                <LogOut className="h-4 w-4" /> Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
