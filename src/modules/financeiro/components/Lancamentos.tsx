import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl, todayKey } from "@/modules/reservas/lib/dates";
import { CATEGORIAS_DESPESA, CATEGORIAS_RECEITA, type Lancamento } from "../lib/calc";
import { apagarLancamento, salvarLancamento, type ImovelCfg } from "../lib/data";

type Novo = Omit<Lancamento, "id">;

export function Lancamentos({ mes, imoveis, lancamentos, onMudou }: { mes: string; imoveis: ImovelCfg[]; lancamentos: Lancamento[]; onMudou: () => void }) {
  const hoje = todayKey();
  const dataPadrao = hoje.startsWith(mes) ? hoje : `${mes}-01`;
  const vazio: Novo = { listing_id: imoveis[0]?.id ?? null, data: dataPadrao, tipo: "despesa", categoria: CATEGORIAS_DESPESA[0]!, descricao: "", valor: 0, quem_paga: "proprietario" };
  const [f, setF] = useState<Novo>(vazio);
  const [valor, setValor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState<string | null>(null);
  const nome = (id: string | null) => imoveis.find((i) => i.id === id)?.name ?? "Geral (sem imóvel)";
  const cats = f.tipo === "receita" ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!(v > 0)) return void toast.error("Informe um valor maior que zero.");
    setSalvando(true);
    try {
      await salvarLancamento({ ...f, valor: v, descricao: f.descricao || null });
      toast.success(f.tipo === "receita" ? "Receita lançada" : "Despesa lançada");
      setF({ ...vazio, tipo: f.tipo, categoria: f.categoria, listing_id: f.listing_id, quem_paga: f.quem_paga });
      setValor("");
      onMudou();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const totalR = lancamentos.filter((l) => l.tipo === "receita").reduce((s, l) => s + l.valor, 0);
  const totalD = lancamentos.filter((l) => l.tipo === "despesa").reduce((s, l) => s + l.valor, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <form onSubmit={salvar} className="h-fit space-y-3 rounded-2xl border border-border bg-card p-5">
        <h3 className="font-display text-lg font-semibold">Novo lançamento</h3>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 text-sm">
          {(["despesa", "receita"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setF({ ...f, tipo: t, categoria: (t === "receita" ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA)[0]! })}
              className={"rounded-lg px-2 py-1.5 font-medium " + (f.tipo === t ? "bg-card shadow-sm" : "text-muted-foreground")}>
              {t === "despesa" ? "Despesa" : "Receita"}
            </button>
          ))}
        </div>
        <Campo label="Imóvel">
          <select value={f.listing_id ?? ""} onChange={(e) => setF({ ...f, listing_id: e.target.value || null })} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
            {imoveis.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            <option value="">Geral (sem imóvel)</option>
          </select>
        </Campo>
        <Campo label="Categoria">
          <select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Data"><Input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} required /></Campo>
          <Campo label="Valor (R$)"><Input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} required /></Campo>
        </div>
        <Campo label={f.tipo === "despesa" ? "Quem paga" : "De quem é a receita"}>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 text-sm">
            {(["proprietario", "gestora"] as const).map((q) => (
              <button key={q} type="button" onClick={() => setF({ ...f, quem_paga: q })} className={"rounded-lg px-2 py-1.5 font-medium " + (f.quem_paga === q ? "bg-card shadow-sm" : "text-muted-foreground")}>
                {q === "proprietario" ? "Proprietário" : "Gestora"}
              </button>
            ))}
          </div>
        </Campo>
        <Campo label="Descrição (opcional)"><Input value={f.descricao ?? ""} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="ex.: troca do chuveiro" /></Campo>
        <Button type="submit" disabled={salvando} className="w-full gap-2">{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Lançar</Button>
      </form>

      <div className="rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap gap-4 border-b border-border px-5 py-3 text-sm">
          <span>Receitas: <b className="tabular-nums">{brl(totalR, 2)}</b></span>
          <span>Despesas: <b className="tabular-nums text-destructive">{brl(totalD, 2)}</b></span>
        </div>
        {!lancamentos.length ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Nenhum lançamento neste mês.</p>
        ) : (
          <ul>
            {lancamentos.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 border-b border-border/60 px-5 py-3 last:border-0">
                <span className={"h-2 w-2 shrink-0 rounded-full " + (l.tipo === "receita" ? "bg-[#2F8F5B]" : "bg-[#B42318]")} />
                <div className="min-w-[200px] flex-1">
                  <p className="text-sm font-medium">{l.categoria}{l.descricao ? <span className="font-normal text-muted-foreground"> · {l.descricao}</span> : null}</p>
                  <p className="text-xs text-muted-foreground">{l.data.split("-").reverse().join("/")} · {nome(l.listing_id)} · {l.quem_paga === "gestora" ? "gestora" : "proprietário"}</p>
                </div>
                <span className={"tabular-nums font-semibold " + (l.tipo === "despesa" ? "text-destructive" : "")}>{l.tipo === "despesa" ? "−" : "+"}{brl(l.valor, 2)}</span>
                {apagar === l.id ? (
                  <Button size="sm" variant="destructive" onClick={async () => { try { await apagarLancamento(l.id); setApagar(null); onMudou(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); } }}>Apagar</Button>
                ) : (
                  <Button size="icon" variant="ghost" title="Apagar" onClick={() => setApagar(l.id)}><Trash2 className="h-4 w-4" /></Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
