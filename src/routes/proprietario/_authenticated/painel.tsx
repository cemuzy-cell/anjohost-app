import { useAccess } from "@/modules/proprietario/hooks/use-session";
import suhpriceLogo from "@/modules/proprietario/assets/suhprice-logo.png.asset.json";
import cleaningFeeMaterial from "@/modules/proprietario/assets/suhcasa-taxa-de-limpeza.pdf.asset.json";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { createOwnerBlock } from "@/modules/proprietario/lib/blocks.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Trash2 } from "lucide-react";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { AppShell } from "@/modules/proprietario/components/AppShell";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/proprietario/components/ui/select";
import { toast } from "sonner";
import { brl, monthKey, monthSummary, occupiedDays, effectiveValue, yearMonthKeys, competenceOf, competenceLabel, channelLabel, type Cost, type Reservation } from "@/modules/proprietario/lib/finance";
import { CHANNEL_INFO, CLEANING_EXPLAIN, CLEANING_WAIVED_EXPLAIN, feeBreakdown } from "@/modules/proprietario/lib/fee-breakdown";
import { downloadMonthlyReport } from "@/modules/proprietario/lib/report";
import { profitability } from "@/modules/proprietario/lib/profitability";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/modules/proprietario/components/ui/dialog";
import { OwnerAppointments } from "@/modules/proprietario/components/Appointments";
import { FutureRates } from "@/modules/proprietario/components/FutureRates";

export const Route = createFileRoute("/proprietario/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Meu imóvel — Anjo Host Investidor" },
      { name: "description", content: "Calendário de reservas, custos e rentabilidade do seu imóvel." },
      { property: "og:title", content: "Meu imóvel — Anjo Host Investidor" },
      { property: "og:description", content: "Calendário de reservas, custos e rentabilidade do seu imóvel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { p?: string } => (typeof s["p"] === "string" ? { p: s["p"] } : {}),
  component: Painel,
});

const FIXED = ["Condomínio", "IPTU", "Internet", "Seguro", "TV"];
const VARIABLE = ["Luz", "Gás", "Água", "Limpeza", "Manutenção"];
const EXCEPTIONAL = ["Reforma", "Conserto", "Móveis / enxoval", "Multa", "Outros"];
const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function Painel() {
  const qc = useQueryClient();
  const search = Route.useSearch();
  const [pid, setPid] = useState<string | undefined>(search.p);
  const [openRes, setOpenRes] = useState<Reservation | null>(null);
  const [showCanceled, setShowCanceled] = useState(false);
  const { data: access } = useAccess();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });

  const props = useQuery({
    queryKey: ["properties"],
    queryFn: async () => {
      const { data: p } = await supabase.from("properties").select("*").order("name");
      const { data: prof } = await supabase.from("profiles").select("id, full_name, email");
      return (p ?? []).map((x) => ({ ...x, owner: prof?.find((o) => o.id === x.owner_id) }));
    },
  });
  const property = props.data?.find((p) => p.id === pid) ?? props.data?.[0];

  const detail = useQuery({
    enabled: !!property,
    queryKey: ["detail", property?.id],
    queryFn: async () => {
      const [r, c, i] = await Promise.all([
        supabase.from("reservations").select("*").eq("property_id", property!.id).order("check_in"),
        supabase.from("property_costs").select("*").eq("property_id", property!.id),
        property!.neighborhood
          ? supabase.from("region_m2_index").select("*").eq("neighborhood", property!.neighborhood).order("month")
          : Promise.resolve({ data: [] as any[] }),
      ]);
      const b = await supabase.from("owner_blocks").select("*").eq("property_id", property!.id).order("start_date");
      return { res: (r.data ?? []) as Reservation[], costs: (c.data ?? []) as Cost[], index: i.data ?? [], blocks: b.data ?? [] };
    },
  });

  const sum = useMemo(
    () => property && detail.data ? monthSummary(month, detail.data.res, detail.data.costs, Number(property.admin_fee_pct), property.retain_cleaning_fee) : null,
    [month, property, detail.data],
  );

  if (props.isLoading) return <AppShell><p className="text-muted-foreground">Carregando…</p></AppShell>;
  if (!property) return <AppShell><div className="rounded-xl border bg-card p-10 text-center"><h2 className="text-xl font-semibold">Nenhum imóvel vinculado</h2><p className="mt-2 text-muted-foreground">A Anjo Host vinculará seu imóvel à sua conta em breve.</p></div></AppShell>;

  const mk = monthKey(month);
  const monthCosts = (detail.data?.costs ?? []).filter((c) => c.month.slice(0, 10) === mk);
  const occ = detail.data ? occupiedDays(month, detail.data.res) : new Map();
  const blockOf = (day: number) => {
    const ds = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return detail.data?.blocks.find((b) => b.start_date <= ds && b.end_date > ds);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: ["detail", property!.id] });
  const firstDow = month.getDay();
  const days = sum?.days ?? 30;
  const index = detail.data?.index ?? [];
  const lastIdx = index[index.length - 1];
  const saleValue = lastIdx ? Number(lastIdx.price_m2) * Number(property.area_m2) : Number(property.sale_value_base);
  const prevIdx = index[index.length - 2];
  const saleVar = lastIdx && prevIdx ? Number(lastIdx.price_m2) / Number(prevIdx.price_m2) - 1 : null;
  const rent = Number(property.traditional_rent);
  const inMonth = (detail.data?.res ?? []).filter((r) => { const ref = competenceOf(r) === "checkout" ? r.check_out : r.check_in; return ref.slice(0, 7) === mk.slice(0, 7); });
  const monthRes = inMonth.filter((r) => r.status !== "canceled");
  const canceledRes = inMonth.filter((r) => r.status === "canceled");

  async function addCost(kind: string, category: string, amount: number, allYear = false) {
    const months = allYear ? yearMonthKeys(mk).filter((m) => m === mk || !(detail.data?.costs ?? []).some((c) => c.month.slice(0, 10) === m && c.kind === kind && c.category === category)) : [mk];
    const { error } = await supabase.from("property_costs").insert(months.map((m) => ({ property_id: property!.id, month: m, kind, category, amount })));
    if (!error && allYear) toast.success(`Lançado em ${months.length} meses de ${mk.slice(0, 4)}`);
    if (error) return void toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["detail", property!.id] });
  }
  const canAddCost = !!access?.isFinance || !access?.isStaff;
  const canDel = (c: Cost) => !!access?.isFinance || (!!c.created_by && c.created_by === access?.userId);
  async function delCost(id: string) {
    const { error } = await supabase.from("property_costs").delete().eq("id", id);
    if (error) return void toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["detail", property!.id] });
  }
  async function copyPrevFixed() {
    const prev = monthKey(new Date(month.getFullYear(), month.getMonth() - 1, 1));
    const rows = (detail.data?.costs ?? []).filter((c) => c.month.slice(0, 10) === prev && c.kind === "fixed");
    if (!rows.length) return void toast.info("Sem custos fixos no mês anterior");
    await supabase.from("property_costs").insert(rows.map((c) => ({ property_id: c.property_id, month: mk, kind: "fixed", category: c.category, amount: c.amount })));
    qc.invalidateQueries({ queryKey: ["detail", property!.id] });
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-widest text-primary">Painel do investidor</p>
          <h1 className="text-3xl font-bold">{property.name}</h1>
          <p className="text-muted-foreground">{[property.neighborhood, property.city].filter(Boolean).join(" · ")} · {Number(property.area_m2)} m² · administração {Number(property.admin_fee_pct)}%</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            {property.rating != null && <span className="rounded-full bg-ink px-3 py-1 font-semibold text-primary">★ {Number(property.rating).toFixed(2)}{property.reviews_count ? ` · ${property.reviews_count} avaliações` : ""}</span>}
            {property.airbnb_url && <a href={property.airbnb_url} target="_blank" rel="noreferrer" className="text-primary underline">Ver no Airbnb</a>}
            {property.stays_url && <a href={property.stays_url} target="_blank" rel="noreferrer" className="text-primary underline">Ver no site Anjo Host</a>}
          </div>
        </div>
        {(props.data?.length ?? 0) > 1 && (
          <Select value={property.id} onValueChange={setPid}>
            <SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
            <SelectContent>
              {props.data!.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.owner ? ` — ${p.owner.full_name || p.owner.email}` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></Button>
        <h2 className="w-52 text-center text-xl font-semibold">{MONTHS[month.getMonth()]} {month.getFullYear()}</h2>
        <Button variant="outline" size="icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></Button>
        <Button variant="outline" className="ml-auto" disabled={!detail.data} onClick={() => downloadMonthlyReport({
          propertyName: property.name, ownerName: property.owner?.full_name || property.owner?.email, month,
          adminPct: Number(property.admin_fee_pct), reservations: detail.data!.res, costs: detail.data!.costs, rent, retain: property.retain_cleaning_fee,
        }).catch((e) => toast.error((e as Error).message))}><Download className="mr-2 h-4 w-4" />Baixar relatório PDF</Button>
      </div>

      {sum && (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Kpi label="Receita bruta" value={brl(sum.gross)} />
          <Kpi label={`Taxa de administração (${Number(property.admin_fee_pct)}%)`} value={brl(sum.adminFee)} />
          <Kpi label="Repasse Anjo Host" value={brl(sum.gross - sum.adminFee)} hint={property.retain_cleaning_fee ? "Receita − taxa de administração, antes dos custos pagos por você" : "Receita − taxa de administração, antes dos custos pagos por você"} highlight />
          <Kpi label="Custos do mês" value={brl(sum.fixed + sum.variable + sum.exceptional)} hint={sum.exceptional ? `inclui ${brl(sum.exceptional)} excepcionais` : undefined} />
          <Kpi label="Resultado líquido" value={brl(sum.net)} highlight />
          <Kpi label="Ocupação" value={`${Math.round(sum.occupancy * 100)}% · ${sum.booked}/${sum.days} noites`} />
          <Kpi label="Diária média" value={brl(sum.adr)} />
          <Kpi label="Custo da noite vazia" value={brl(sum.emptyNightCost)} hint="Custos fixos ÷ dias do mês" />
          <Kpi label="Custo da noite ocupada" value={brl(sum.occupiedNightCost)} hint={`Fixos ÷ dias + variáveis ÷ dias (${brl(sum.variablePerNight)})`} />
        </div>
      )}

      {sum && detail.data && (
        <MonthlyProfit month={month} sum={sum} res={detail.data.res} costs={detail.data.costs} pct={Number(property.admin_fee_pct)} retain={property.retain_cleaning_fee}
          saleValue={saleValue} rent={rent} onPick={(y, m) => setMonth(new Date(y, m, 1))} />
      )}

      {mk.slice(0, 7) >= new Date().toISOString().slice(0, 7) && <FutureRates propertyId={property.id} month={mk.slice(0, 7)} />}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-5 lg:col-span-2">
          <h3 className="mb-4 font-semibold">Calendário de reservas</h3>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDow }).map((_, i) => <div key={"e" + i} />)}
            {Array.from({ length: days }).map((_, i) => {
              const o = occ.get(i + 1);
              const bl = !o ? blockOf(i + 1) : undefined;
              return (
                <div key={i} onClick={() => o && setOpenRes(o.r)} className={`min-h-20 ${o ? "cursor-pointer hover:ring-2 hover:ring-primary" : ""} rounded-md border p-1.5 text-left text-xs ${o ? "border-primary/40 bg-occupied" : bl ? "bg-ink text-ink-foreground" : "bg-muted/40"}`}>
                  <div className="font-semibold">{i + 1}</div>
                  {o?.start && <div className="mt-1 truncate font-medium text-accent-foreground">{o.r.guest_name || "Hóspede"}</div>}
                  {bl && <div className="mt-1 truncate text-[10px]">{bl.kind === "own_use" ? "Uso próprio" : bl.guest_full_name || "Reserva própria"}</div>}
                  {!o && !bl && sum && <div className="mt-1 text-[10px] text-muted-foreground">vazia −{brl(sum.emptyNightCost)}</div>}
                </div>
              );
            })}
          </div>
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold">Reservas do mês</h4>
              <Button type="button" variant={showCanceled ? "default" : "outline"} size="sm" onClick={() => setShowCanceled((v) => !v)}>
                {showCanceled ? "Ocultar canceladas" : `Ver canceladas (${canceledRes.length})`}
              </Button>
            </div>
            <div className="divide-y text-sm">
              {monthRes.length === 0 && <p className="py-2 text-muted-foreground">Nenhuma reserva neste mês.</p>}
              {monthRes.map((r) => {
                const fb = feeBreakdown(r, property.retain_cleaning_fee, Number(property.admin_fee_pct));
                return (
                  <button type="button" key={r.id} onClick={() => setOpenRes(r)} className="block w-full py-2 text-left hover:text-primary">
                    <div className="flex justify-between gap-3">
                      <span>{r.guest_name || "Hóspede"} <span className="text-muted-foreground">· {fmt(r.check_in)} → {fmt(r.check_out)}</span></span>
                      <span className="font-medium">{brl(effectiveValue(r, property.retain_cleaning_fee))} <span className="text-xs text-muted-foreground">· {channelLabel(r)}</span></span>
                    </div>
                    {fb.guestPaid > 0 && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Hóspede pagou {brl(fb.guestPaid)} · taxa do canal −{brl(fb.channelFee)}{fb.channelFee > 0 ? ` (${fb.channelFeePct.toLocaleString("pt-BR")}%)` : ""} · {fb.cleaningWaived ? "limpeza não cobrada (maior que a reserva)" : `limpeza ${brl(fb.cleaning)} paga pelo hóspede`}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
            {showCanceled && (
              <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <h4 className="text-sm font-semibold text-destructive">Reservas canceladas do mês</h4>
                <p className="mt-1 text-xs text-muted-foreground">Reservas que foram canceladas. Elas não ocupam o calendário e não entram na receita, na comissão nem no resultado do mês.</p>
                <div className="mt-2 divide-y text-sm">
                  {canceledRes.length === 0 && <p className="py-2 text-muted-foreground">Nenhuma reserva cancelada neste mês.</p>}
                  {canceledRes.map((r) => (
                    <button type="button" key={r.id} onClick={() => setOpenRes(r)} className="block w-full py-2 text-left hover:text-primary">
                      <div className="flex justify-between gap-3">
                        <span><span className="line-through">{r.guest_name || "Hóspede"}</span> <span className="text-muted-foreground">· {fmt(r.check_in)} → {fmt(r.check_out)}</span> <span className="ml-1 text-destructive">cancelada</span></span>
                        <span className="text-muted-foreground"><span className="line-through">{brl(Number(r.total_value) || 0)}</span> <span className="text-xs">· {channelLabel(r)}</span></span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <BlockForm propertyId={property.id} blocks={detail.data?.blocks ?? []} onDone={refresh} />
          <section className="rounded-xl border bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Custos do mês</h3>
              {canAddCost && <button onClick={copyPrevFixed} className="text-xs text-primary hover:underline">Copiar fixos do mês anterior</button>}
            </div>
            <CostGroup title="Fixos" kind="fixed" options={FIXED} rows={monthCosts.filter((c) => c.kind === "fixed")} onAdd={addCost} onDel={delCost} canAdd={canAddCost} canDel={canDel} />
            <CostGroup title="Variáveis" kind="variable" options={VARIABLE} rows={monthCosts.filter((c) => c.kind === "variable")} onAdd={addCost} onDel={delCost} canAdd={canAddCost} canDel={canDel} />
            <CostGroup title="Excepcionais (só no resultado do mês)" kind="exceptional" options={EXCEPTIONAL} rows={monthCosts.filter((c) => c.kind === "exceptional")} onAdd={addCost} onDel={delCost} canAdd={canAddCost} canDel={canDel} />
          </section>

          <section className="rounded-xl border bg-card p-5">
            <h3 className="font-semibold">Comparativo com aluguel tradicional</h3>
            <div className="mt-3 space-y-1 text-sm">
              <Row k="Aluguel tradicional (mês)" v={brl(rent)} />
              <Row k="Resultado Anjo Host (mês)" v={brl(sum?.net ?? 0)} />
            </div>
            {sum && rent > 0 && (
              <p className={`mt-3 rounded-md p-3 text-sm font-semibold ${sum.net >= rent ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}>
                {sum.net >= rent ? "+" : ""}{brl(sum.net - rent)} ({Math.round(((sum.net - rent) / rent) * 100)}%) vs aluguel tradicional
              </p>
            )}
          </section>

          <section className="rounded-xl bg-ink p-5 text-ink-foreground">
            <h3 className="font-semibold">Valor estimado de venda</h3>
            <p className="mt-2 text-3xl font-bold text-primary">{brl(saleValue)}</p>
            <p className="mt-1 text-sm text-ink-foreground/70">
              {lastIdx ? `${brl(Number(lastIdx.price_m2))}/m² em ${property.neighborhood} (${lastIdx.source ?? "FipeZap"}, ${fmt(lastIdx.month).slice(3)})` : "Valor base informado no contrato"}
            </p>
            {saleVar !== null && <p className="mt-1 text-sm">Variação mensal: <b>{(saleVar * 100).toFixed(2)}%</b></p>}
            {saleValue > 0 && sum && <p className="mt-3 text-sm text-ink-foreground/70">Rentabilidade líquida do mês: {((sum.net / saleValue) * 100).toFixed(2)}% do valor do imóvel</p>}
          </section>

          <OwnerAppointments propertyId={property.id} userId={access?.userId ?? null} />
          <OwnerMaterials />
        </div>
      </div>
      {detail.data && <YearView year={month.getFullYear()} res={detail.data.res} costs={detail.data.costs} pct={Number(property.admin_fee_pct)} retain={property.retain_cleaning_fee} onPick={(y, m) => setMonth(new Date(y, m, 1))} />}
      <Suhprice propertyId={property.id} neighborhood={property.neighborhood} month={month} occ={occ} />
      <CleaningReports propertyId={property.id} />
      <ResDialog r={openRes} pct={Number(property.admin_fee_pct)} retain={property.retain_cleaning_fee} onClose={() => setOpenRes(null)} />
    </AppShell>
  );
}

function ResDialog({ r, pct, retain, onClose }: { r: Reservation | null; pct: number; retain: boolean; onClose: () => void }) {
  if (!r) return null;
  const nights = Math.max(1, Math.round((new Date(r.check_out).getTime() - new Date(r.check_in).getTime()) / 86400000));
  const v = effectiveValue(r, retain), comp = competenceOf(r);
  const ref = comp === "checkin" ? r.check_in : comp === "checkout" ? r.check_out : null;
  const fb = feeBreakdown(r, retain, pct);
  const ch = CHANNEL_INFO[fb.kind];
  const pctTxt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{r.guest_name || "Hóspede"}</DialogTitle></DialogHeader>
        {r.status === "canceled" && <p className="rounded-md bg-destructive/10 p-3 text-sm font-medium text-destructive">Reserva cancelada — não entra na receita, na comissão nem no resultado do mês. Os valores abaixo são apenas para consulta.</p>}
        <div className="space-y-1.5 text-sm">
          <Row k="Canal" v={channelLabel(r)} />
          <Row k="Check-in → check-out" v={`${fmt(r.check_in)} → ${fmt(r.check_out)}`} />
          <Row k="Noites" v={String(nights)} />
          <Row k="Diária média (base)" v={brl(v / nights)} />

          <div className="mt-3 rounded-lg border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">Cálculo da reserva</p>
            <div className="space-y-1.5">
              <Row k="Valor pago pelo hóspede" v={brl(fb.guestPaid)} />
              <Row k={`(−) Taxa do canal ${ch.name}${fb.channelFee > 0 ? ` · ${pctTxt(fb.channelFeePct)}%` : ""}`} v={`− ${brl(fb.channelFee)}`} />
              <Row k={fb.cleaningDeducted ? "(−) Taxa de limpeza (paga pelo hóspede)" : fb.cleaningWaived ? "Taxa de limpeza: não cobrada (maior que a reserva)" : "Taxa de limpeza paga pelo hóspede (fica na base)"} v={fb.cleaningDeducted ? `− ${brl(fb.cleaning)}` : fb.cleaningWaived ? brl(0) : brl(fb.cleaning)} />
              {Math.abs(fb.adjustment) >= 0.01 && <Row k={fb.corrected ? "Ajuste da Anjo Host (valor corrigido)" : "Ajuste de conciliação"} v={`${fb.adjustment > 0 ? "+" : "−"} ${brl(Math.abs(fb.adjustment))}`} />}
              <div className="border-t pt-1.5"><Row k="= Base de cálculo" v={brl(fb.base)} /></div>
              <Row k={`(−) Taxa de administração (${pctTxt(pct)}%)`} v={`− ${brl(fb.adminFee)}`} />
              <div className="border-t pt-1.5 font-semibold"><Row k="= Líquido para o proprietário" v={brl(fb.net)} /></div>
            </div>
          </div>
          {r.override_note && <p className="text-xs text-muted-foreground">Obs.: {r.override_note}</p>}

          <div className="mt-3 space-y-2 text-xs text-muted-foreground">
            <p><b className="text-foreground">Taxa do canal — {ch.name}:</b> {ch.explain}{fb.channelFee > 0 && fb.guestPaid > 0 ? ` Nesta reserva: ${brl(fb.channelFee)}, ${pctTxt(fb.channelFeePct)}% do valor pago pelo hóspede.` : ""}</p>
            <p><b className="text-foreground">Taxa de limpeza:</b> {CLEANING_EXPLAIN} {fb.cleaningDeducted ? "Por isso ela sai antes da comissão: não é receita da hospedagem e não sai da sua diária." : fb.cleaningWaived ? CLEANING_WAIVED_EXPLAIN : "No seu contrato ela permanece na base de cálculo."}</p>
            <p><b className="text-foreground">Comissão de administração:</b> é a única parcela que remunera a gestão da Anjo Host e incide sobre a base de cálculo, nunca sobre as taxas.</p>
          </div>
          <p className="pt-2 text-xs text-muted-foreground">Competência: {competenceLabel[comp]}{ref ? ` (${MONTHS[Number(ref.slice(5, 7)) - 1]}/${ref.slice(0, 4)})` : ""}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const fmt = (s: string) => s.slice(0, 10).split("-").reverse().join("/");

const MATERIALS = [
  {
    title: "Taxa de limpeza não é perda. É matemática.",
    summary: "Por que a simulação no Airbnb mostra o bruto, por que a conta do “perdi 50%” está errada e como a Anjo Host protege o seu líquido.",
    url: cleaningFeeMaterial.url,
  },
];

function OwnerMaterials() {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Materiais Anjo Host</h3>
      <div className="mt-3 space-y-3">
        {MATERIALS.map((m) => (
          <div key={m.url} className="rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold leading-snug">{m.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{m.summary}</p>
              </div>
            </div>
            <Button asChild size="sm" className="mt-3 w-full">
              <a href={m.url} target="_blank" rel="noreferrer">Abrir material (PDF)</a>
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

function Kpi({ label, value, highlight, hint }: { label: string; value: string; highlight?: boolean; hint?: string | undefined }) {
  return (
    <div className={`rounded-xl border p-4 ${highlight ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>
      <p className={`text-xs ${highlight ? "" : "text-muted-foreground"}`}>{label}</p>
      <p className="mt-1 font-display text-xl font-bold">{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>;
}

function CostGroup({ title, kind, options, rows, onAdd, onDel, canAdd, canDel }: {
  title: string; kind: string; options: string[]; rows: Cost[];
  onAdd: (k: string, c: string, a: number, all?: boolean) => void; onDel: (id: string) => void; canAdd: boolean; canDel: (c: Cost) => boolean;
}) {
  const [cat, setCat] = useState(options[0]);
  const [amt, setAmt] = useState("");
  const [all, setAll] = useState(false);
  return (
    <div className="mb-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      {rows.map((c) => (
        <div key={c.id} className="flex items-center justify-between py-1 text-sm">
          <span>{c.category}</span>
          <span className="flex items-center gap-2">{brl(Number(c.amount))}{canDel(c) ? <button onClick={() => onDel(c.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button> : <span className="w-3.5" title="Lançado pela Anjo Host" />}</span>
        </div>
      ))}
      {canAdd && <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!amt) return; onAdd(kind, cat ?? "", Number(amt.replace(",", ".")), all); setAmt(""); }}>
        <Input list={`opts-${kind}`} value={cat} onChange={(e) => setCat(e.target.value)} className="h-8" />
        <datalist id={`opts-${kind}`}>{options.map((o) => <option key={o} value={o} />)}</datalist>
        <Input placeholder="R$" value={amt} onChange={(e) => setAmt(e.target.value)} className="h-8 w-24" inputMode="decimal" />
        <Button size="sm" type="submit">+</Button>
      </form>}
      {canAdd && kind === "fixed" && <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Lançar em todos os meses do ano</label>}
    </div>
  );
}

type Block = { id: string; kind: string; start_date: string; end_date: string; guests_count: number | null; guest_full_name: string | null; guest_phone: string | null; stays_synced: boolean; guesty_synced?: boolean };
function BlockForm({ propertyId, blocks, onDone }: { propertyId: string; blocks: Block[]; onDone: () => void }) {
  const create = useServerFn(createOwnerBlock);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<"own_use" | "owner_booking">("own_use");
  const [f, setF] = useState({ start: "", end: "", guests: "", name: "", phone: "", note: "" });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.end <= f.start) return void toast.error("A saída deve ser depois da entrada");
    setBusy(true);
    try {
      const r = await create({ data: {
        property_id: propertyId, kind, start_date: f.start, end_date: f.end,
        guests_count: f.guests ? Number(f.guests) : null, guest_full_name: f.name || null, guest_phone: f.phone || null, note: f.note || null,
      } });
      if (r.synced) toast.success("Datas bloqueadas na Guesty — os canais fecham essas noites");
      else toast.warning(r.error ?? "Pedido salvo; bloqueio na Guesty pendente");
      setF({ start: "", end: "", guests: "", name: "", phone: "", note: "" });
      onDone();
    } catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  }
  async function del(b: Block) {
    if (b.stays_synced || b.guesty_synced) return void toast.info("Estas datas já estão bloqueadas nos canais. Para cancelar, fale com a Anjo Host.");
    await supabase.from("owner_blocks").delete().eq("id", b.id); onDone();
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="rounded-xl border bg-card p-5">
      <h3 className="font-semibold">Bloquear datas</h3>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-sm">
        <button type="button" onClick={() => setKind("own_use")} className={`rounded-md py-1.5 ${kind === "own_use" ? "bg-card font-semibold shadow-sm" : ""}`}>Uso próprio</button>
        <button type="button" onClick={() => setKind("owner_booking")} className={`rounded-md py-1.5 ${kind === "owner_booking" ? "bg-card font-semibold shadow-sm" : ""}`}>Reserva minha</button>
      </div>
      <form onSubmit={submit} className="mt-3 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} required aria-label="Entrada" />
          <Input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} required aria-label="Saída" />
        </div>
        <Input placeholder="Nº de hóspedes" inputMode="numeric" value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })} required={kind === "owner_booking"} />
        <Input placeholder="Nome completo do hóspede" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required={kind === "owner_booking"} />
        <Input placeholder="Telefone de contato" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required={kind === "owner_booking"} />
        <Input placeholder="Observação (opcional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Enviando…" : "Bloquear datas"}</Button>
      </form>
      <div className="mt-4 space-y-1 text-sm">
        {blocks.filter((b) => b.end_date >= today).map((b) => (
          <div key={b.id} className="flex items-center justify-between">
            <span>{fmt(b.start_date)} → {fmt(b.end_date)} · {b.kind === "own_use" ? "Uso próprio" : b.guest_full_name}{b.guesty_synced ? " ✓ bloqueado nos canais" : b.stays_synced ? " ✓ na Stays" : " (pendente)"}</span>
            <button onClick={() => del(b)} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </section>
  );
}

type Media = { url: string; type: "photo" | "video" };
type Check = { item: string; ok: boolean; note?: string };
function CleaningReports({ propertyId }: { propertyId: string }) {
  const q = useQuery({
    queryKey: ["cleaning", propertyId],
    queryFn: async () => (await supabase.from("cleaning_reports").select("*").eq("property_id", propertyId).order("finished_at", { ascending: false }).limit(20)).data ?? [],
  });
  return (
    <section className="mt-8 rounded-xl border bg-card p-5">
      <h3 className="mb-4 font-semibold">Limpezas de check-out</h3>
      {(q.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum relatório de limpeza ainda.</p>}
      <div className="space-y-6">
        {(q.data ?? []).map((c) => {
          const media = (c.media ?? []) as unknown as Media[];
          const list = (c.checklist ?? []) as unknown as Check[];
          return (
            <div key={c.id} className="border-t pt-4 first:border-t-0 first:pt-0">
              <p className="text-sm font-medium">{new Date(c.finished_at).toLocaleString("pt-BR")}{c.cleaner_name ? ` · ${c.cleaner_name}` : ""}</p>
              {list.length > 0 && (
                <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                  {list.map((i, k) => <li key={k} className={i.ok ? "" : "text-destructive"}>{i.ok ? "✓" : "✗"} {i.item}{i.note ? ` — ${i.note}` : ""}</li>)}
                </ul>
              )}
              {c.notes && <p className="mt-2 text-sm text-muted-foreground">{c.notes}</p>}
              {media.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {media.map((m, k) => m.type === "video"
                    ? <video key={k} src={m.url} controls className="aspect-square w-full rounded-md bg-muted object-cover" />
                    : <a key={k} href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt="Foto da limpeza" loading="lazy" className="aspect-square w-full rounded-md object-cover" /></a>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Suhprice({ propertyId, neighborhood, month, occ }: { propertyId: string; neighborhood: string | null; month: Date; occ: Map<number, unknown> }) {
  const from = monthKey(month), to = monthKey(new Date(month.getFullYear(), month.getMonth() + 1, 1));
  const q = useQuery({
    queryKey: ["suhprice", propertyId, from],
    queryFn: async () => (await supabase.from("market_occupancy").select("scope,date,occupancy,occupancy_ly").in("scope", [`prop:${propertyId}`, "city"]).gte("date", from).lt("date", to)).data ?? [],
  });
  const rows = q.data ?? [];
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const get = (scope: string, d: number) => rows.find((r) => r.scope === scope && Number(r.date.slice(8, 10)) === d);
  const avg = (scope: string) => { const v = rows.filter((r) => r.scope === scope && r.occupancy != null).map((r) => Number(r.occupancy)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const nb = avg(`prop:${propertyId}`), city = avg("city"), mine = (occ.size / days) * 100;
  const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n)}%`);
  return (
    <section className="mt-8 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-3 font-semibold"><img src={suhpriceLogo.url} alt="SuhPrice" className="h-12 w-auto max-w-full rounded" /><span className="text-sm text-muted-foreground">ocupação do mercado</span></h3>
        <p className="text-xs text-muted-foreground">Fonte: PriceLabs (anúncios Airbnb da região)</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Kpi label="Seu imóvel" value={pct(mine)} />
        <Kpi label={`Região ${neighborhood ?? "do imóvel"}`} value={pct(nb)} />
        <Kpi label="Rio de Janeiro*" value={pct(city)} />
      </div>
      {rows.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Sem dados de mercado para este mês.</p> : (
        <div className="mt-5 flex h-40 items-end gap-[3px]">
          {Array.from({ length: days }).map((_, i) => {
            const n = get(`prop:${propertyId}`, i + 1)?.occupancy, c = get("city", i + 1)?.occupancy, booked = occ.has(i + 1);
            return (
              <div key={i} className="group relative flex h-full flex-1 flex-col justify-end" title={`Dia ${i + 1}: região ${pct(n == null ? null : Number(n))} · Rio ${pct(c == null ? null : Number(c))}${booked ? " · seu imóvel ocupado" : ""}`}>
                <div className="relative w-full rounded-t-sm bg-primary/70" style={{ height: `${Number(n ?? 0)}%` }}>
                  {c != null && <div className="absolute inset-x-0 h-0.5 bg-foreground" style={{ bottom: `${(Number(c) / Math.max(Number(n ?? 0), 1)) * 100}%` }} />}
                </div>
                <div className={`mt-1 h-1.5 w-full rounded-full ${booked ? "bg-success" : "bg-muted"}`} />
                <span className="mt-0.5 text-center text-[9px] text-muted-foreground">{i + 1}</span>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">Barras: ocupação da região por dia · linha: média Rio · faixa verde: seu imóvel ocupado. *Média das regiões dos imóveis Anjo Host no Rio.</p>
    </section>
  );
}

const pctTxt = (n: number, d = 1) => `${(n * 100).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${brl(Math.abs(n))}`;

function MonthlyProfit({ month, sum, res, costs, pct, retain, saleValue, rent, onPick }: {
  month: Date; sum: ReturnType<typeof monthSummary>; res: Reservation[]; costs: Cost[]; pct: number; retain: boolean;
  saleValue: number; rent: number; onPick: (y: number, m: number) => void;
}) {
  const prev = monthSummary(new Date(month.getFullYear(), month.getMonth() - 1, 1), res, costs, pct, retain);
  const p = profitability(sum, saleValue, rent, prev);
  const name = MONTHS[month.getMonth()]!;
  const last12 = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(month.getFullYear(), month.getMonth() - 11 + i, 1);
    return { d, net: monthSummary(d, res, costs, pct, retain).net };
  });
  const maxAbs = Math.max(1, ...last12.map((x) => Math.abs(x.net)));
  const hasNeg = last12.some((x) => x.net < 0);
  const scale = Math.max(1, p.gross);
  const steps: { label: string; value: number; kind: "in" | "out" | "total"; hint?: string }[] = [
    { label: "Receita das reservas", value: p.gross, kind: "in", hint: "Base das reservas do mês, já sem taxa do canal e limpeza" },
    { label: `Taxa de administração Anjo Host (${pct}%)`, value: -p.adminFee, kind: "out" },
    { label: "Repasse Anjo Host", value: p.payout, kind: "total" },
    { label: "Custos fixos", value: -p.fixed, kind: "out", hint: "Condomínio, IPTU, internet e outros" },
    { label: "Custos variáveis", value: -p.variable, kind: "out", hint: "Luz, gás, limpezas e outros" },
    ...(p.exceptional ? [{ label: "Custos excepcionais", value: -p.exceptional, kind: "out" as const, hint: "Reformas, consertos e compras do mês" }] : []),
    { label: "Resultado líquido para você", value: p.net, kind: "total" },
  ];

  return (
    <section className="mt-8 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">Rentabilidade de {name.toLowerCase()} {month.getFullYear()}</h3>
        <span className="text-xs text-muted-foreground">Mesma conta dos cartões acima, do PDF e da visão anual</span>
      </div>
      <p className="mt-2 text-sm">
        {p.gross > 0
          ? <>Em {name.toLowerCase()}, o apartamento deixou <b className={p.net < 0 ? "text-destructive" : "text-primary"}>{brl(p.net)}</b> para você.{p.margin != null && p.net > 0 && <> De cada <b>R$ 100</b> recebidos das reservas, <b>{brl(p.margin * 100)}</b> ficaram com você depois da comissão e dos custos.</>}</>
          : <>Ainda não há receita de reservas em {name.toLowerCase()}. {p.costs > 0 ? <>Os custos do mês somam <b>{brl(p.costs)}</b>.</> : null}</>}
      </p>

      <div className="mt-5 grid gap-6 lg:grid-cols-5">
        <div className="space-y-2 lg:col-span-3">
          {steps.map((s) => (
            <div key={s.label} className={s.kind === "total" ? "rounded-md bg-muted/60 px-2 py-1.5" : "px-2"}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={s.kind === "total" ? "font-semibold" : ""}>{s.kind === "out" ? "− " : s.kind === "total" ? "= " : "+ "}{s.label}</span>
                <span className={`whitespace-nowrap ${s.kind === "total" ? "font-bold" : ""} ${s.value < 0 ? (s.kind === "total" ? "text-destructive" : "text-muted-foreground") : ""}`}>{s.kind === "out" && Math.abs(s.value) >= 0.005 ? `−${brl(Math.abs(s.value))}` : brl(s.kind === "out" ? 0 : s.value)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-muted">
                <div className={`h-2 rounded-full ${s.kind === "out" ? "bg-destructive/60" : s.value < 0 ? "bg-destructive" : s.kind === "total" ? "bg-primary" : "bg-success"}`} style={{ width: `${Math.min(100, (Math.abs(s.value) / scale) * 100)}%` }} />
              </div>
              {s.hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{s.hint}</p>}
            </div>
          ))}
        </div>

        <div className="grid content-start gap-3 sm:grid-cols-2 lg:col-span-2">
          <Ratio label="Margem do mês" value={p.margin == null ? "—" : pctTxt(p.margin)} hint="Parte da receita que fica com você" tone={p.margin == null ? undefined : p.margin >= 0} />
          <Ratio label="Sobre o valor do imóvel" value={p.yieldMonth == null ? "—" : `${pctTxt(p.yieldMonth, 2)} no mês`} hint={p.yieldYear == null ? "Valor do imóvel não informado" : `≈ ${pctTxt(p.yieldYear)} ao ano neste ritmo`} tone={p.yieldMonth == null ? undefined : p.yieldMonth >= 0} />
          <Ratio label="Vs. aluguel tradicional" value={p.vsRent == null ? "—" : signed(p.vsRent)} hint={p.vsRentPct == null ? "Aluguel tradicional não informado" : `${p.vsRentPct >= 0 ? "+" : ""}${pctTxt(p.vsRentPct, 0)} sobre ${brl(rent)}`} tone={p.vsRent == null ? undefined : p.vsRent >= 0} />
          <Ratio label={`Vs. ${MONTHS[(month.getMonth() + 11) % 12]!.toLowerCase()}`} value={p.vsPrev == null ? "—" : signed(p.vsPrev)} hint={`Resultado anterior: ${brl(prev.net)}`} tone={p.vsPrev == null ? undefined : p.vsPrev >= 0} />
        </div>
      </div>

      <div className="mt-6">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resultado líquido nos últimos 12 meses</p>
        <div className="flex h-28 items-stretch gap-1">
          {last12.map(({ d, net }) => {
            const h = (Math.abs(net) / maxAbs) * 100;
            const sel = d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear();
            return (
              <button key={d.toISOString()} type="button" onClick={() => onPick(d.getFullYear(), d.getMonth())}
                title={`${MONTHS[d.getMonth()]} ${d.getFullYear()}: ${brl(net)}`}
                className={`group flex flex-1 flex-col rounded-sm ${sel ? "ring-2 ring-primary" : "hover:bg-muted/60"}`}>
                <div className={`flex flex-col justify-end ${hasNeg ? "h-1/2" : "h-full"}`}>
                  {net >= 0 && <div className="mx-auto w-3/4 rounded-t-sm bg-primary" style={{ height: `${h}%` }} />}
                </div>
                {hasNeg && <div className="flex h-1/2 flex-col justify-start border-t">{net < 0 && <div className="mx-auto w-3/4 rounded-b-sm bg-destructive" style={{ height: `${h}%` }} />}</div>}
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex gap-1 text-center text-[10px] text-muted-foreground">
          {last12.map(({ d }) => <span key={d.toISOString()} className="flex-1">{MONTHS[d.getMonth()]!.slice(0, 3)}</span>)}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">Toque num mês para ver o detalhe dele.</p>
      </div>
    </section>
  );
}

function Ratio({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: boolean | undefined }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 font-display text-lg font-bold ${tone === true ? "text-success" : tone === false ? "text-destructive" : ""}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function YearView({ year: initial, res, costs, pct, retain, onPick }: { year: number; res: Reservation[]; costs: Cost[]; pct: number; retain: boolean; onPick: (y: number, m: number) => void }) {
  const [year, setYear] = useState(initial);
  const rows = MONTHS.map((_, m) => monthSummary(new Date(year, m, 1), res, costs, pct, retain));
  const t = rows.reduce((a, r) => ({ gross: a.gross + r.gross, adminFee: a.adminFee + r.adminFee, costs: a.costs + r.fixed + r.variable + r.exceptional, net: a.net + r.net, booked: a.booked + r.booked, days: a.days + r.days }), { gross: 0, adminFee: 0, costs: 0, net: 0, booked: 0, days: 0 });
  return (
    <section className="mt-8 rounded-xl border bg-card p-5">
      <div className="mb-3 flex items-center gap-3">
        <h3 className="font-semibold">Visão anual</h3>
        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setYear(year - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="font-semibold">{year}</span>
        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setYear(year + 1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr><th className="py-2">Mês</th><th className="text-right">Receita</th><th className="text-right">Administração</th><th className="text-right">Repasse Anjo Host</th><th className="text-right">Custos</th><th className="text-right">Líquido</th><th className="text-right">Ocupação</th></tr>
          </thead>
          <tbody>
            {rows.map((r, m) => (
              <tr key={m} onClick={() => onPick(year, m)} className="cursor-pointer border-t hover:bg-muted/50">
                <td className="py-1.5">{MONTHS[m]}</td>
                <td className="text-right">{brl(r.gross)}</td>
                <td className="text-right text-muted-foreground">{brl(r.adminFee)}</td>
                <td className="text-right">{brl(r.gross - r.adminFee)}</td>
                <td className="text-right text-muted-foreground">{brl(r.fixed + r.variable + r.exceptional)}</td>
                <td className={`text-right font-medium ${r.net < 0 ? "text-destructive" : ""}`}>{brl(r.net)}</td>
                <td className="text-right">{Math.round(r.occupancy * 100)}%</td>
              </tr>
            ))}
            <tr className="border-t-2 font-semibold">
              <td className="py-2">Total {year}</td>
              <td className="text-right">{brl(t.gross)}</td>
              <td className="text-right">{brl(t.adminFee)}</td>
              <td className="text-right">{brl(t.gross - t.adminFee)}</td>
              <td className="text-right">{brl(t.costs)}</td>
              <td className="text-right text-primary">{brl(t.net)}</td>
              <td className="text-right">{Math.round((t.booked / t.days) * 100)}%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
