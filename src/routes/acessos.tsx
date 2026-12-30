import { createFileRoute, redirect } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mail, Trash2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { BlocosPicker, Painel, Vazio } from "@/components/Painel";
import { BLOCOS, carregarAcesso, sb, type Acesso, type Bloco, type Cliente } from "@/lib/access";
import { initials } from "@/lib/session";
import { convidarPessoa } from "@/lib/acessos.functions";

export const Route = createFileRoute("/acessos")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/acessos" } });
    const a = await carregarAcesso();
    if (a.papel !== "admin") throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Acessos da equipe · Anjo Host" }] }),
  component: AcessosPage,
});

type Membro = { id: string; user_id: string; papel: "admin" | "membro"; blocos: Bloco[]; ativo: boolean; created_at: string };
type Perfil = { id: string; full_name: string | null; nome: string | null; email: string | null; last_seen_at: string | null };

function AcessosPage() {
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [membros, setMembros] = useState<Membro[] | null>(null);
  const [perfis, setPerfis] = useState<Record<string, Perfil>>({});
  const [eu, setEu] = useState<string | null>(null);
  const [novo, setNovo] = useState({ nome: "", email: "", papel: "membro" as "admin" | "membro", blocos: ["operacao"] as Bloco[] });
  const [enviando, setEnviando] = useState(false);
  const [remover, setRemover] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const a = await carregarAcesso(true);
    setAcesso(a);
    const { data: s } = await supabase.auth.getSession();
    setEu(s.session?.user.id ?? null);
    if (!a.cliente_id) return;
    const [{ data: c }, { data: m, error }] = await Promise.all([
      sb.from("ah_clientes").select("*").eq("id", a.cliente_id).single(),
      sb.from("ah_membros").select("*").eq("cliente_id", a.cliente_id).order("created_at"),
    ]);
    if (error) throw new Error(error.message);
    setCliente(c as Cliente);
    const lista = (m ?? []) as Membro[];
    setMembros(lista);
    if (lista.length) {
      const { data: p } = await sb.from("profiles").select("id, full_name, nome, email, last_seen_at").in("id", lista.map((x) => x.user_id));
      setPerfis(Object.fromEntries(((p ?? []) as Perfil[]).map((x) => [x.id, x])));
    }
  }, []);
  useEffect(() => {
    void carregar().catch((e: Error) => toast.error(e.message));
  }, [carregar]);

  const contratados = (cliente?.blocos ?? []) as Bloco[];

  async function atualizar(m: Membro, mudanca: Partial<Membro>) {
    const { error } = await sb.from("ah_membros").update(mudanca).eq("id", m.id);
    if (error) throw new Error(error.message);
    setMembros((lista) => (lista ?? []).map((x) => (x.id === m.id ? { ...x, ...mudanca } : x)));
  }

  async function convidar(e: React.FormEvent) {
    e.preventDefault();
    if (!acesso?.cliente_id) return;
    if (novo.papel === "membro" && !novo.blocos.length) return void toast.error("Escolha pelo menos um bloco.");
    setEnviando(true);
    try {
      const r = await convidarPessoa({ data: { clienteId: acesso.cliente_id, ...novo, blocos: novo.papel === "admin" ? contratados : novo.blocos } });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.convidado ? `Convite enviado para ${novo.email}` : `${novo.email} já tinha conta e foi incluído na equipe`);
      setNovo({ nome: "", email: "", papel: "membro", blocos: ["operacao"] });
      await carregar();
    } finally {
      setEnviando(false);
    }
  }

  const nomeDe = (m: Membro) => perfis[m.user_id]?.full_name || perfis[m.user_id]?.nome || perfis[m.user_id]?.email?.split("@")[0] || "Pessoa convidada";

  return (
    <Painel
      titulo="Acessos da equipe"
      subtitulo={cliente ? <>Quem da equipe de <span className="font-medium text-[#1A201E]">{cliente.nome}</span> pode abrir cada bloco do app.</> : "Carregando…"}
    >
      <form onSubmit={convidar} className="mb-6 rounded-2xl border border-border bg-white p-5 shadow-[0_1px_2px_rgb(26_32_30/0.04)]">
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#1E3D3A]" />
          <h2 className="font-display text-lg font-semibold">Convidar pessoa</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-1.5"><Label className="text-[13px]">Nome</Label><Input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} required /></div>
          <div className="space-y-1.5"><Label className="text-[13px]">E-mail</Label><Input type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} required /></div>
          <div className="space-y-1.5">
            <Label className="text-[13px]">Perfil</Label>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EEE8DE] p-1 text-sm">
              {(["membro", "admin"] as const).map((p) => (
                <button key={p} type="button" onClick={() => setNovo({ ...novo, papel: p })} className={"rounded-lg px-3 py-1.5 font-medium " + (novo.papel === p ? "bg-white shadow-sm" : "text-[#6A6259]")}>
                  {p === "admin" ? "Administrador" : "Equipe"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <Label className="text-[13px]">Blocos liberados</Label>
            {novo.papel === "admin" ? (
              <p className="text-sm text-[#6A6259]">O administrador abre todos os blocos contratados e gerencia os acessos.</p>
            ) : (
              <BlocosPicker valor={novo.blocos} opcoes={contratados} onChange={(b) => setNovo({ ...novo, blocos: b })} />
            )}
          </div>
          <Button type="submit" disabled={enviando} className="gap-2">{enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Enviar convite</Button>
        </div>
      </form>

      {!membros ? (
        <div className="flex justify-center py-16 text-[#6A6259]"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : !membros.length ? (
        <Vazio>Ninguém na equipe ainda. Convide a primeira pessoa acima.</Vazio>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-white">
          {membros.map((m, i) => {
            const voce = m.user_id === eu;
            return (
              <div key={m.id} className={"flex flex-wrap items-center gap-4 px-5 py-4 " + (i ? "border-t border-[#EEE8DE]" : "") + (m.ativo ? "" : " opacity-60")}>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#1E3D3A] text-xs font-semibold text-[#D3A85B]">{initials(nomeDe(m))}</span>
                <div className="min-w-[180px] flex-1">
                  <p className="font-medium text-[#1A201E]">{nomeDe(m)} {voce && <span className="text-xs font-normal text-[#6A6259]">(você)</span>}</p>
                  <p className="text-xs text-[#6A6259]">{perfis[m.user_id]?.email ?? "convite enviado"}</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <SelectSalvar
                    valor={m.papel}
                    disabled={voce}
                    onSalvar={(v) => atualizar(m, { papel: v as Membro["papel"] })}
                    className="h-8 rounded-lg border border-[#D8CFC2] bg-white px-2 text-xs"
                  >
                    <option value="membro">Equipe</option>
                    <option value="admin">Administrador</option>
                  </SelectSalvar>
                </div>
                <div className="min-w-[220px]">
                  {m.papel === "admin" ? (
                    <p className="text-xs text-[#6A6259]">Todos os blocos: {BLOCOS.filter((b) => contratados.includes(b.id)).map((b) => b.label).join(", ")}</p>
                  ) : (
                    <BlocosSalvar valor={m.blocos} opcoes={contratados} onSalvar={(b) => atualizar(m, { blocos: b })} />
                  )}
                </div>
                <div className="ml-auto flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-[#6A6259]">
                    <SwitchSalvar valor={m.ativo} disabled={voce} onSalvar={(v) => atualizar(m, { ativo: v })} rotulo={(v) => (v ? "Ativo" : "Pausado")} />
                  </label>
                  {!voce && (remover === m.id ? (
                    <Button size="sm" variant="destructive" onClick={async () => {
                      const { error } = await sb.from("ah_membros").delete().eq("id", m.id);
                      if (error) toast.error(error.message); else { toast.success("Pessoa removida da equipe"); setRemover(null); void carregar(); }
                    }}>Confirmar</Button>
                  ) : (
                    <Button size="icon" variant="ghost" title="Remover da equipe" onClick={() => setRemover(m.id)}><Trash2 className="h-4 w-4" /></Button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs text-[#6A6259]">Cada pessoa vê só os dados deste cliente. Remover tira o acesso a este cliente, mas não apaga a conta.</p>
    </Painel>
  );
}

function BlocosSalvar({ valor, opcoes, onSalvar }: { valor: Bloco[]; opcoes: Bloco[]; onSalvar: (b: Bloco[]) => unknown }) {
  const d = useSalvarDepois(valor, onSalvar, (a, b) => [...a].sort().join() === [...b].sort().join());
  return (
    <div className="space-y-1.5">
      <BlocosPicker valor={d.rascunho} opcoes={opcoes} onChange={d.setRascunho} />
      {d.botoes}
    </div>
  );
}
