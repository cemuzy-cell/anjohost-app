import { ENERGIA_ASSINATURA, MESES, moeda } from "@/modules/crm/lib/assinatura";

export function PrecosAssinatura({ valores }: { valores: (number | null)[] }) {
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Aluguel por assinatura — valores mensais</h2>
    <p className="text-sm text-muted-foreground">{ENERGIA_ASSINATURA}</p>
    <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
      {MESES.map((mes, i) => <div key={mes} className="border-b py-3">
        <dt className="text-sm text-muted-foreground">{mes}</dt>
        <dd className="font-semibold">{valores[i] == null ? "Sob consulta" : moeda(valores[i])}</dd>
      </div>)}
    </dl>
  </section>;
}