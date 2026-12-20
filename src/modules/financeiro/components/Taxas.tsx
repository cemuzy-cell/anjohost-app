import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { channelInfo } from "@/modules/reservas/lib/db";
import { salvarCanal, salvarImovel, type Canal, type ImovelCfg } from "../lib/data";

type Campo = "taxa_limpeza" | "custo_limpeza" | "taxa_adm_pct";

export function Taxas({ imoveis, canais, onMudou }: { imoveis: ImovelCfg[]; canais: Canal[]; onMudou: () => void }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3">
          <h3 className="font-display text-lg font-semibold">Taxas por imóvel</h3>
          <p className="text-xs text-muted-foreground">Salva ao sair do campo. Vale para o cálculo de todos os meses.</p>
        </div>
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-4 py-3">Imóvel</th>
              <th className="px-4 py-3">Proprietário</th>
              <th className="px-4 py-3 text-right">Taxa de limpeza (hóspede)</th>
              <th className="px-4 py-3 text-right">Custo da limpeza</th>
              <th className="px-4 py-3 text-right">Taxa de adm (%)</th>
            </tr>
          </thead>
          <tbody>
            {imoveis.map((i) => (
              <tr key={i.id} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 font-medium">{i.name}{!i.active && <span className="ml-1 text-xs text-muted-foreground">(arquivado)</span>}</td>
                <td className="px-4 py-2"><Texto inicial={i.proprietario ?? ""} onSalvar={(v) => salvarImovel(i.id, { proprietario: v || null }).then(onMudou)} /></td>
                {(["taxa_limpeza", "custo_limpeza", "taxa_adm_pct"] as Campo[]).map((c) => (
                  <td key={c} className="px-4 py-2"><Numero inicial={i[c]} sufixo={c === "taxa_adm_pct" ? "%" : undefined} onSalvar={(v) => salvarImovel(i.id, { [c]: v }).then(onMudou)} /></td>
                ))}
              </tr>
            ))}
            {!imoveis.length && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Cadastre imóveis no módulo Reservas.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="h-fit rounded-2xl border border-border bg-card p-5">
        <h3 className="font-display text-lg font-semibold">Comissão dos canais</h3>
        <p className="mb-4 text-xs text-muted-foreground">Percentual que cada canal retém do valor da reserva. Os valores iniciais são só uma referência: ajuste aos seus contratos.</p>
        <div className="space-y-2">
          {canais.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3">
              <span className="text-sm">{channelInfo(c.canal).label}</span>
              <div className="w-28"><Numero inicial={c.comissao_pct} sufixo="%" onSalvar={(v) => salvarCanal(c.id, v).then(onMudou)} /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Numero({ inicial, sufixo, onSalvar }: { inicial: number; sufixo?: string | undefined; onSalvar: (v: number) => Promise<unknown> }) {
  const [v, setV] = useState(String(inicial).replace(".", ","));
  return (
    <div className="relative">
      <Input
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={async () => {
          const n = Number(v.replace(/\./g, "").replace(",", "."));
          if (!Number.isFinite(n) || n < 0) { toast.error("Valor inválido"); setV(String(inicial).replace(".", ",")); return; }
          if (n === inicial) return;
          try { await onSalvar(n); toast.success("Salvo"); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao salvar"); }
        }}
        className={"h-9 text-right tabular-nums " + (sufixo ? "pr-7" : "")}
      />
      {sufixo && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{sufixo}</span>}
    </div>
  );
}

function Texto({ inicial, onSalvar }: { inicial: string; onSalvar: (v: string) => Promise<unknown> }) {
  const [v, setV] = useState(inicial);
  return (
    <Input
      value={v}
      placeholder="—"
      onChange={(e) => setV(e.target.value)}
      onBlur={async () => {
        if (v.trim() === inicial) return;
        try { await onSalvar(v.trim()); toast.success("Salvo"); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao salvar"); }
      }}
      className="h-9"
    />
  );
}
