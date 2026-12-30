import { useCallback, useEffect, useState } from "react";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { toast } from "sonner";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { brl } from "@/modules/reservas/lib/dates";
import { rodarPrecoAuto } from "@/modules/reservas/lib/preco-auto.functions";

type Im = { id: string; name: string; short_name: string | null; base_price: number; preco_auto: boolean; preco_auto_min: number | null; preco_auto_max: number | null; preco_auto_ia: boolean };
type Log = { id: string; executado_em: string; imoveis: number; noites_alteradas: number; resumo: string | null; erro: string | null };

/** Agente de precificação automático: liga por imóvel, com piso e teto. Roda todo dia às 6h15. */
export function PrecoAuto() {
  const [ims, setIms] = useState<Im[] | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [rodando, setRodando] = useState(false);

  const carregar = useCallback(async () => {
    const [i, l] = await Promise.all([
      db.from("ch_listings").select("id,name,short_name,base_price,preco_auto,preco_auto_min,preco_auto_max,preco_auto_ia").eq("active", true).order("sort_order").order("name"),
      db.from("ch_preco_auto_log").select("*").order("executado_em", { ascending: false }).limit(10),
    ]);
    if (i.error) return void toast.error(i.error.message);
    setIms(((i.data ?? []) as Im[]).map((x) => ({ ...x, base_price: Number(x.base_price) })));
    setLogs((l.data ?? []) as Log[]);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function campo(id: string, c: Partial<Im>) {
    const { error } = await db.from("ch_listings").update(c).eq("id", id);
    if (error) { toast.error(error.message); throw new Error(error.message); }
    setIms((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ...c } : x)));
    toast.success("Salvo");
  }
  async function rodar() {
    setRodando(true);
    try {
      const r = await rodarPrecoAuto();
      if (!r.ok) toast.error(r.error);
      else toast.success(r.resumo);
      void carregar();
    } finally {
      setRodando(false);
    }
  }

  if (!ims) return <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const ligados = ims.filter((i) => i.preco_auto).length;

  return (
    <div className="space-y-4">
      <Cartao
        titulo="Preço automático"
        acao={<Button size="sm" className="gap-1.5" disabled={rodando || !ligados} onClick={() => void rodar()}>{rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Rodar agora</Button>}
      >
        <p className="px-5 pt-3 text-sm text-muted-foreground">
          Todo dia às 6h15, o agente recalcula o preço e o mínimo de noites das noites livres dos próximos 180 dias: fim de semana, feriados, Réveillon e Carnaval, ocupação da carteira, última hora e buracos entre reservas. Respeita o mínimo e o máximo de cada imóvel, as regras de mínimo de noites e manda só o que mudou para os canais.
        </p>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-2">Imóvel</th>
                <th className="px-3 py-2">Preço base</th>
                <th className="px-3 py-2">Automático</th>
                <th className="px-3 py-2">Nunca abaixo de (R$)</th>
                <th className="px-3 py-2">Nunca acima de (R$)</th>
                <th className="px-3 py-2">Revisão por IA</th>
              </tr>
            </thead>
            <tbody>
              {ims.map((i) => (
                <tr key={i.id} className="border-b border-border/60 last:border-0">
                  <td className="px-5 py-2 font-medium">{i.short_name || i.name}</td>
                  <td className="px-3 py-2 tabular-nums">{i.base_price > 0 ? brl(i.base_price) : <span className="text-destructive">sem preço base</span>}</td>
                  <td className="px-3 py-2"><SwitchSalvar avisar={false} valor={i.preco_auto} disabled={!(i.base_price > 0)} onSalvar={(v) => campo(i.id, { preco_auto: v })} /></td>
                  <td className="px-3 py-2"><Valor v={i.preco_auto_min} placeholder={i.base_price > 0 ? String(Math.round(i.base_price * 0.6)) : ""} onSalvar={(v) => campo(i.id, { preco_auto_min: v })} /></td>
                  <td className="px-3 py-2"><Valor v={i.preco_auto_max} placeholder="sem teto" onSalvar={(v) => campo(i.id, { preco_auto_max: v })} /></td>
                  <td className="px-3 py-2"><SwitchSalvar avisar={false} valor={i.preco_auto_ia} disabled={!i.preco_auto} onSalvar={(v) => campo(i.id, { preco_auto_ia: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-5 py-3 text-xs text-muted-foreground">
          Sem mínimo, o piso é 60% do preço base. Com o automático ligado, preços alterados à mão nas noites livres podem ser recalculados no dia seguinte. A revisão por IA vale nos planos com agentes de IA.
        </p>
      </Cartao>

      <Cartao titulo="Últimas execuções">
        {!logs.length ? (
          <Vazio>Ainda não rodou. Ligue o automático em pelo menos um imóvel e use "Rodar agora" ou espere a próxima manhã.</Vazio>
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((l) => (
              <li key={l.id} className="px-5 py-2.5 text-sm">
                <span className="mr-2 text-xs text-muted-foreground">{new Date(l.executado_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                {l.erro ? <span className="text-destructive">Erro: {l.erro}</span> : l.resumo}
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
}

function Valor({ v, placeholder, onSalvar }: { v: number | null; placeholder?: string; onSalvar: (v: number | null) => unknown }) {
  return (
    <div className="w-44">
      <CampoSalvar
        type="number"
        min={0}
        className="h-8 w-28"
        placeholder={placeholder}
        avisar={false}
        valor={v == null ? "" : String(v)}
        validar={(t) => (t.trim() === "" || Number.isFinite(Number(t.replace(",", "."))) ? null : "Valor inválido")}
        onSalvar={(t) => onSalvar(t.trim() === "" ? null : Number(t.replace(",", ".")))}
      />
    </div>
  );
}
