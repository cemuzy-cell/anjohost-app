import { locale } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { futureNightlyRates } from "@/modules/proprietario/lib/nightly-rates.functions";
import { Button } from "@/modules/proprietario/components/ui/button";

const money = (value: number | null | undefined, currency = "BRL") => value == null ? "—" : new Intl.NumberFormat(locale(), { style: "currency", currency }).format(value);
export function FutureRates({ propertyId, month }: { propertyId: string; month: string }) {
  const read = useServerFn(futureNightlyRates);
  const q = useQuery({ queryKey: ["future-rates", propertyId, month], queryFn: () => read({ data: { propertyId, month } }), staleTime: 15 * 60000, retry: false, refetchOnWindowFocus: false });
  const days = q.data?.pms.days ?? [];
  return (
    <section aria-label="Diárias futuras" className="mt-8 border-y py-6">
      <div className="flex items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">AnjoPrice · preços futuros</p><h3 className="mt-1 text-xl font-semibold">Diárias por canal</h3></div>
        <Button variant="outline" size="icon" aria-label="Atualizar diárias" title="Atualizar diárias" disabled={q.isFetching} onClick={() => q.refetch()}><RefreshCw className={q.isFetching ? "animate-spin motion-reduce:animate-none" : ""} /></Button>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Diária de hospedagem calculada com os acréscimos cadastrados no PMS, sem adicionar limpeza ou taxas extras. Não é repasse líquido: a comissão do canal e a administração não foram descontadas. Promoções, planos tarifários e descontos podem mudar o preço final anunciado no Airbnb e Booking.</p>
      {q.isPending && <p className="mt-4 text-sm text-muted-foreground">Consultando diárias…</p>}
      {q.isError && <p className="mt-4 text-sm text-destructive">Não foi possível consultar as diárias. Tente atualizar.</p>}
      {q.data?.pms.notice && <p className="mt-4 text-sm text-muted-foreground">{q.data.pms.notice}</p>}
      {q.data?.priceLabs.notice && <p className="mt-2 text-xs text-muted-foreground">{q.data.priceLabs.notice}</p>}
      {days.length > 0 && <div className="mt-4 max-h-96 overflow-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground"><tr><th className="py-3">Data</th><th>Disponibilidade</th><th className="text-right">PMS</th><th className="text-right">Airbnb · estimada</th><th className="text-right">Booking · estimada</th><th className="text-right">PriceLabs · referência</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.date} className="border-t"><td className="py-3">{new Date(`${d.date}T12:00:00`).toLocaleDateString(locale(), { day: "2-digit", month: "2-digit" })}</td><td className={d.status === "Livre" ? "text-success" : "text-muted-foreground"}>{d.status}<span className="block text-xs text-muted-foreground">Mín. {d.minNights} noite(s)</span></td><td className="text-right tabular-nums">{money(d.base, d.currency)}</td><td className="text-right font-semibold tabular-nums">{money(d.airbnb, d.currency)}</td><td className="text-right font-semibold tabular-nums">{money(d.booking, d.currency)}</td><td className="text-right tabular-nums">{money(q.data?.priceLabs.days.find((p) => p.date === d.date)?.price, q.data?.priceLabs.days.find((p) => p.date === d.date)?.currency)}</td></tr>)}</tbody>
        </table>
      </div>}
      {q.data && <p className="mt-3 text-xs text-muted-foreground">Consultado em {new Date(q.data.checkedAt).toLocaleString(locale())} · — significa preço ou acréscimo indisponível; não representa diária zero.</p>}
    </section>
  );
}