import { useEffect, useState } from "react";
import { Info, TriangleAlert, Trophy } from "lucide-react";
import { Input } from "@/components/ui/input";
import { brl } from "@/modules/reservas/lib/dates";
import type { Cenario } from "@/modules/financeiro/lib/impostos";

export function Campo({ rotulo, dica, valor, sufixo, onChange }: { rotulo: string; dica?: string; valor: number; sufixo?: string; onChange: (v: number) => void }) {
  const [txt, setTxt] = useState(fmt(valor));
  useEffect(() => setTxt(fmt(valor)), [valor]);
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {rotulo}
        {dica && <span title={dica}><Info className="h-3 w-3" /></span>}
      </span>
      <div className="relative mt-1">
        {!sufixo && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>}
        <Input
          inputMode="decimal"
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={() => {
            const n = Number(txt.replace(/\./g, "").replace(",", "."));
            if (!Number.isFinite(n) || n < 0) { setTxt(fmt(valor)); return; }
            onChange(n);
            setTxt(fmt(n));
          }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className={"h-9 text-right tabular-nums " + (sufixo ? "pr-7" : "pl-8")}
        />
        {sufixo && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{sufixo}</span>}
      </div>
    </label>
  );
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

export function Comparacao({ cenarios, receita, rotuloLiquido }: { cenarios: Cenario[]; receita: number; rotuloLiquido: string }) {
  const melhor = cenarios.length > 1 && receita > 0 ? cenarios.reduce((a, b) => (b.liquido > a.liquido ? b : a)) : null;
  const outro = melhor ? cenarios.find((c) => c !== melhor) : null;
  return (
    <div className="space-y-3">
      {melhor && outro && melhor.liquido !== outro.liquido && (
        <div className="flex items-center gap-2 rounded-xl border border-[#2F8F5B]/30 bg-[#2F8F5B]/10 px-4 py-2.5 text-sm text-[#1f6b42]">
          <Trophy className="h-4 w-4 shrink-0" />
          <span><b>{melhor.titulo}</b> deixa {brl(melhor.liquido - outro.liquido)} a mais por mês ({brl((melhor.liquido - outro.liquido) * 12)} por ano).</span>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {cenarios.map((c) => (
          <section key={c.id} className={"rounded-2xl border bg-card p-5 " + (c === melhor ? "border-[#1E3D3A] ring-1 ring-[#1E3D3A]/30" : "border-border")}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-semibold">{c.titulo}</h3>
              {c === melhor && <span className="rounded-full bg-[#1E3D3A] px-2 py-0.5 text-[11px] font-medium text-[#F4EFE7]">Menor custo</span>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Imposto por mês</p>
                <p className="font-display text-2xl font-semibold tabular-nums">{brl(c.imposto)}</p>
                <p className="text-[11px] text-muted-foreground">{brl(c.anual)} por ano · {pct(c.aliquotaEfetiva)} da receita</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{rotuloLiquido}</p>
                <p className={"font-display text-2xl font-semibold tabular-nums " + (c.liquido < 0 ? "text-destructive" : "text-[#1E3D3A]")}>{brl(c.liquido)}</p>
                <p className="text-[11px] text-muted-foreground">{brl(c.liquido * 12)} por ano</p>
              </div>
            </div>
            <table className="mt-4 w-full text-sm">
              <tbody>
                {c.tributos.map((t) => (
                  <tr key={t.nome} className="border-t border-border/60">
                    <td className="py-1.5 text-muted-foreground">{t.nome}</td>
                    <td className="py-1.5 text-right tabular-nums">{brl(t.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {c.avisos.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                {c.avisos.map((a) => <li key={a} className="flex gap-1.5"><Info className="mt-0.5 h-3 w-3 shrink-0" />{a}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

export function Notas({ itens }: { itens: string[] }) {
  return (
    <section className="rounded-2xl border border-[#D3A85B]/40 bg-[#D3A85B]/10 p-5">
      <h3 className="mb-2 flex items-center gap-1.5 font-display text-base font-semibold text-[#8a6420]"><TriangleAlert className="h-4 w-4" /> Reforma tributária e taxas</h3>
      <ul className="space-y-1.5 text-sm text-[#6b4e19]">
        {itens.map((t) => <li key={t}>• {t}</li>)}
      </ul>
    </section>
  );
}
