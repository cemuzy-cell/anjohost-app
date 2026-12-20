import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import suhpriceLogo from "@/modules/proprietario/assets/suhprice-logo.png.asset.json";
import { Button } from "@/modules/proprietario/components/ui/button";
import type { DemoProperty } from "@/modules/proprietario/lib/demo-data";

const percent = (n: number) => `${Math.round(n)}%`;

/** Market values are illustrative, generated locally without PriceLabs calls. */
export function DemoSuhprice({ property, month, occupied }: { property: DemoProperty; month: Date; occupied: Map<number, unknown> }) {
  const [selected, setSelected] = useState<number | null>(null);
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = property.neighborhood === "Ipanema" ? 8 : property.neighborhood === "Botafogo" ? -5 : 0;
  const rows = Array.from({ length: days }, (_, i) => {
    const weekend = [0, 5, 6].includes(new Date(month.getFullYear(), month.getMonth(), i + 1).getDay());
    const city = 44 + (month.getMonth() % 4) * 3 + (weekend ? 14 : 0) + ((i * 7) % 13);
    return { day: i + 1, city, region: Math.min(96, city + 6 + offset + ((i * 3) % 9)), mine: occupied.has(i + 1) ? 100 : 0 };
  });
  const region = rows.reduce((s, r) => s + r.region, 0) / days;
  const city = rows.reduce((s, r) => s + r.city, 0) / days;
  const mine = occupied.size / days * 100;
  const current = rows.find(r => r.day === selected);
  return <section aria-label="SuhPrice demonstrativo" className="mt-8 border-t pt-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="flex flex-wrap items-center gap-3"><img src={suhpriceLogo.url} alt="SuhPrice" className="h-12 w-auto max-w-full rounded" /><span className="text-sm text-muted-foreground">Ocupação do mercado</span></h3>
      <span className="text-xs font-medium text-muted-foreground">Dados simulados · Não são dados reais da PriceLabs</span>
    </div>
    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Summary label="Seu imóvel" value={mine} />
      <Summary label={`Região ${property.neighborhood}`} value={region} />
      <Summary label="Rio de Janeiro" value={city} />
    </div>
    <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
      <span className="flex items-center gap-2"><span className="h-3 w-3 bg-primary" />Região</span>
      <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-foreground" />Rio de Janeiro</span>
      <span className="flex items-center gap-2"><span className="h-3 w-3 bg-success" />Seu imóvel ocupado</span>
    </div>
    <div className="mt-4 h-64 w-full min-w-0" role="img" aria-label={`Ocupação diária simulada: imóvel ${percent(mine)}, região ${percent(region)}, Rio ${percent(city)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 10, right: 8, bottom: 0, left: -15 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={10} />
          <YAxis domain={[0, 100]} tickFormatter={percent} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={({ active, payload }) => {
            const row = payload?.[0]?.payload as typeof rows[number] | undefined;
            if (!active || !row) return null;
            return <div className="rounded-md border bg-popover p-3 text-xs text-popover-foreground"><p className="mb-2 font-semibold">Dia {row.day}</p><p>Região: {percent(row.region)}</p><p>Rio: {percent(row.city)}</p><p>Seu imóvel: {row.mine ? "Ocupado" : "Livre"}</p></div>;
          }} />
          <Bar dataKey="region" fill="var(--primary)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
          <Line dataKey="city" stroke="var(--foreground)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line dataKey="mine" stroke="var(--success)" strokeWidth={0} dot={({ cx, cy, payload }) => <circle key={payload.day} cx={cx} cy={cy} r={payload.mine ? 3 : 0} fill="var(--success)" />} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">Consultar dia:</span>{rows.map(r => <Button key={r.day} variant={selected === r.day ? "default" : "ghost"} size="icon" className="h-7 w-7 text-xs" aria-label={`Ocupação do dia ${r.day}`} onClick={() => setSelected(r.day)}>{r.day}</Button>)}</div>
    <p aria-live="polite" className="mt-3 min-h-10 text-sm text-muted-foreground">{current ? `Dia ${current.day}: região ${percent(current.region)} · Rio ${percent(current.city)} · seu imóvel ${current.mine ? "ocupado" : "livre"}.` : `Seu imóvel está ${Math.abs(mine - region).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} pontos percentuais ${mine >= region ? "acima" : "abaixo"} da região neste mês.`}</p>
  </section>;
}

function Summary({ label, value }: { label: string; value: number }) {
  return <div className="min-w-0 border-l-2 border-primary pl-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{percent(value)}</p></div>;
}