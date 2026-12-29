import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Painel, Vazio } from "@/components/Painel";
import { carregarAcesso, sb, type Acesso } from "@/lib/access";

export const Route = createFileRoute("/historico")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/historico" } });
  },
  head: () => ({ meta: [{ title: "Histórico de uso · Anjo Host" }] }),
  component: HistoricoPage,
});

type Linha = { id: number; created_at: string; email: string | null; user_id: string | null; cliente_id: string | null; acao: string; detalhe: Record<string, unknown>; agente: string | null };

const ACOES: Record<string, string> = {
  login: "Entrou com e-mail e senha",
  saida: "Saiu do app",
  "2fa:ativado": "Ativou a verificação em duas etapas",
  "2fa:verificado": "Confirmou o código de duas etapas",
  "2fa:codigo_errado": "Errou o código de duas etapas",
  "2fa:cadastro_falhou": "Falhou ao ativar duas etapas",
  tela: "Abriu a tela",
  "ch_bookings:insert": "Criou uma reserva",
  "ch_bookings:update": "Alterou uma reserva",
  "ch_bookings:delete": "Apagou uma reserva",
  "ch_listings:insert": "Cadastrou um imóvel/quarto",
  "ch_listings:update": "Alterou um imóvel/quarto",
  "ch_listings:delete": "Apagou um imóvel/quarto",
  "ch_rates:insert": "Definiu preços",
  "ch_rates:update": "Alterou preços",
};

function descrever(l: Linha) {
  const d = l.detalhe ?? {};
  const partes: string[] = [];
  if (d["caminho"]) partes.push(String(d["caminho"]));
  if (d["nome"]) partes.push(String(d["nome"]));
  if (d["entrada"]) partes.push(`${d["entrada"]} → ${d["saida"] ?? ""}`);
  if (d["status"]) partes.push(String(d["status"]));
  if (d["dias"]) partes.push(`${d["dias"]} dia(s): ${d["de"]} a ${d["ate"]}`);
  if (d["preco_base"]) partes.push(`base R$ ${d["preco_base"]}`);
  return partes.join(" · ");
}

function aparelho(ua: string | null) {
  if (!ua) return "";
  const so = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "";
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "";
  return [so, nav].filter(Boolean).join(" · ");
}

function HistoricoPage() {
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [clientes, setClientes] = useState<Record<string, string>>({});
  const [dias, setDias] = useState(7);
  const [busca, setBusca] = useState("");
  const [soAcessos, setSoAcessos] = useState(false);

  useEffect(() => {
    void carregarAcesso().then(setAcesso);
  }, []);

  useEffect(() => {
    setLinhas(null);
    const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
    void (async () => {
      const { data, error } = await sb.from("ah_historico").select("*").gte("created_at", desde).order("created_at", { ascending: false }).limit(1000);
      if (error) {
        toast.error(error.message);
        setLinhas([]);
        return;
      }
      const lista = (data ?? []) as Linha[];
      setLinhas(lista);
      const ids = [...new Set(lista.map((x) => x.cliente_id).filter(Boolean))] as string[];
      if (ids.length) {
        const { data: c } = await sb.from("ah_clientes").select("id,nome").in("id", ids);
        setClientes(Object.fromEntries(((c ?? []) as { id: string; nome: string }[]).map((x) => [x.id, x.nome])));
      }
    })();
  }, [dias]);

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (linhas ?? []).filter((l) => {
      if (soAcessos && !(l.acao === "login" || l.acao === "saida" || l.acao.startsWith("2fa:"))) return false;
      if (!q) return true;
      return [l.email, ACOES[l.acao] ?? l.acao, descrever(l), clientes[l.cliente_id ?? ""]].join(" ").toLowerCase().includes(q);
    });
  }, [linhas, busca, soAcessos, clientes]);

  const escopo = acesso?.master ? "de todos os clientes" : acesso?.papel === "admin" ? "da sua equipe" : "da sua conta";

  return (
    <Painel
      titulo="Histórico de uso"
      subtitulo={`Entradas, verificações em duas etapas, telas abertas e alterações em reservas, imóveis e preços, ${escopo}.`}
      acoes={
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {[1, 7, 30, 90].map((d) => (
            <button key={d} onClick={() => setDias(d)} className={"rounded-lg px-3 py-1.5 font-medium " + (dias === d ? "bg-[#1E3D3A] text-white" : "bg-white text-[#1E3D3A] ring-1 ring-[#D8CFC2]")}>
              {d === 1 ? "24 h" : `${d} dias`}
            </button>
          ))}
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input placeholder="Buscar por pessoa, ação, imóvel…" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-sm bg-white" />
        <label className="flex items-center gap-2 text-sm text-[#4A4540]">
          <input type="checkbox" checked={soAcessos} onChange={(e) => setSoAcessos(e.target.checked)} /> Só entradas e saídas
        </label>
        <span className="text-xs text-[#6A6259]">{filtradas.length} registro(s)</span>
      </div>
      {linhas === null ? (
        <Loader2 className="h-6 w-6 animate-spin text-[#1E3D3A]" />
      ) : !filtradas.length ? (
        <Vazio>Nenhum registro no período.</Vazio>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E4DCCF] bg-white">
          <table className="w-full text-sm">
            <thead className="bg-[#1E3D3A] text-left text-[11px] uppercase tracking-wider text-[#F4EFE7]">
              <tr>
                <th className="px-4 py-2.5">Quando</th>
                <th className="px-4 py-2.5">Pessoa</th>
                {acesso?.master && <th className="px-4 py-2.5">Cliente</th>}
                <th className="px-4 py-2.5">O que fez</th>
                <th className="px-4 py-2.5">Detalhe</th>
                <th className="px-4 py-2.5">Aparelho</th>
              </tr>
            </thead>
            <tbody>
              {filtradas.map((l) => (
                <tr key={l.id} className="border-t border-[#EFE8DC] align-top">
                  <td className="whitespace-nowrap px-4 py-2 text-[#4A4540]">{new Date(l.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-4 py-2">{l.email ?? "—"}</td>
                  {acesso?.master && <td className="px-4 py-2 text-[#4A4540]">{clientes[l.cliente_id ?? ""] ?? "—"}</td>}
                  <td className={"px-4 py-2 " + (l.acao.includes("errado") || l.acao.includes("falhou") ? "font-medium text-[#B23A2B]" : "")}>{ACOES[l.acao] ?? l.acao}</td>
                  <td className="px-4 py-2 text-[#4A4540]">{descrever(l)}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-xs text-[#6A6259]">{aparelho(l.agente)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Painel>
  );
}
