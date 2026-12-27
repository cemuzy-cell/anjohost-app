import { locale } from "@/lib/i18n";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Download, Building2, UserRound, ArrowUpRight, CalendarDays, RotateCcw } from "lucide-react";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import apartmentPhoto from "@/modules/proprietario/assets/demo-copacabana.jpg";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/proprietario/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/modules/proprietario/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/modules/proprietario/components/ui/dialog";
import { demoAccount, demoData, demoProperties } from "@/modules/proprietario/lib/demo-data";
import { brl, monthSummary, occupiedDays, competenceOf, type Reservation } from "@/modules/proprietario/lib/finance";
import { CHANNEL_INFO, CLEANING_EXPLAIN, feeBreakdown } from "@/modules/proprietario/lib/fee-breakdown";
import { profitability } from "@/modules/proprietario/lib/profitability";
import { downloadMonthlyReport } from "@/modules/proprietario/lib/report";
import { toast } from "sonner";
import { DemoPrecificador } from "@/modules/proprietario/components/DemoPrecificador";
import { OwnerTaxSim } from "@/modules/proprietario/components/OwnerTaxSim";

const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const initialMonth = new Date(2026, 10, 1);
const shortDate = (s: string) => s.slice(0, 10).split("-").reverse().join("/");
const pct = (n: number | null) => n === null ? "—" : `${(n * 100).toLocaleString(locale(), { maximumFractionDigits: 2 })}%`;

export function DemoPanel({ guestName }: { guestName?: string }) {
  const [pid, setPid] = useState("demo-copa");
  const [month, setMonth] = useState(initialMonth);
  const [tab, setTab] = useState("month");
  const [open, setOpen] = useState<Reservation | null>(null);
  const [canceled, setCanceled] = useState(false);
  const property = demoProperties.find(p => p.id === pid) ?? demoProperties[0];
  const data = useMemo(() => property ? demoData(property, month.getFullYear()) : { reservations: [], costs: [] }, [property, month.getFullYear()]);
  const taxData = useMemo(() => { const y = new Date().getFullYear(); if (!property) return { reservations: [], costs: [] }; const a = demoData(property, y - 1), b = demoData(property, y); return { reservations: [...a.reservations, ...b.reservations], costs: [...a.costs, ...b.costs] }; }, [property]);
  if (!property) return null;
  const summary = monthSummary(month, data.reservations, data.costs, property.adminPct);
  const prev = monthSummary(new Date(month.getFullYear(), month.getMonth() - 1, 1), data.reservations, data.costs, property.adminPct);
  const profit = profitability(summary, property.saleValue, property.rent, prev);
  const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  const monthReservations = data.reservations.filter(r => (competenceOf(r) === "checkout" ? r.check_out : r.check_in).startsWith(key));
  const list = monthReservations.filter(r => canceled ? r.status === "canceled" : r.status !== "canceled");
  const costs = data.costs.filter(c => c.month.startsWith(key));
  const occupied = occupiedDays(month, data.reservations);
  const annual = months.map((name, i) => ({ name, ...monthSummary(new Date(month.getFullYear(), i, 1), data.reservations, data.costs, property.adminPct) }));
  const breakdown = open ? feeBreakdown(open, true, property.adminPct) : null;
  function reset() { setPid("demo-copa"); setMonth(initialMonth); setTab("month"); setCanceled(false); setOpen(null); }
  async function pdf() {
    if (!property) return;
    try {
      await downloadMonthlyReport({ propertyName: `DEMO - ${property.name}`, ownerName: demoAccount.name, month, adminPct: property.adminPct, reservations: data.reservations, costs: data.costs, rent: property.rent, retain: true });
    } catch { toast.error("Não foi possível gerar o relatório. Tente novamente."); }
  }
  return <div className="min-h-screen">
    <header className="bg-ink text-ink-foreground">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-4"><img src={logo.url} alt="Anjo Host" className="object-contain h-9" /><span className="border-l border-ink-foreground/25 pl-4 text-sm font-semibold text-primary">Demonstração</span></div>
        <div className="flex items-center gap-2"><Button variant="ghost" size="icon" onClick={reset} aria-label="Reiniciar demonstração" title="Reiniciar demonstração"><RotateCcw /></Button><Button variant="outline" className="text-foreground" asChild><Link to="/proprietario/auth">Acessar minha conta <ArrowUpRight /></Link></Button></div>
      </div>
    </header>
    <div className="border-b bg-accent px-4 py-2 text-center text-sm text-accent-foreground">Conta demonstrativa · Todos os apartamentos, hóspedes e valores são fictícios.</div>
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm text-muted-foreground">Olá, {guestName || "Marina"}</p><h1 className="mt-1 text-3xl font-bold">Meus investimentos</h1></div>
        <Select value={pid} onValueChange={v => { setPid(v); setCanceled(false); }}><SelectTrigger aria-label="Selecionar apartamento" className="w-full sm:w-80"><Building2 className="mr-2 h-4 w-4" /><SelectValue /></SelectTrigger><SelectContent>{demoProperties.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="mb-7 grid items-center gap-5 border-b pb-7 md:grid-cols-[240px_1fr]">
        <img src={apartmentPhoto} alt="Apartamento ilustrativo da demonstração Anjo Host" width={1280} height={768} className="aspect-[5/3] w-full rounded-lg object-cover" />
        <div><h2 className="text-2xl font-semibold">{property.name}</h2><p className="mt-1 text-muted-foreground">{property.neighborhood} · Rio de Janeiro · {property.area} m²</p><div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm"><span>★ {property.rating} · {property.reviews} avaliações simuladas</span><span>Administração: {property.adminPct}%</span><span>Contrato desde {property.contract}</span></div></div>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap"><TabsTrigger value="month">Resultado mensal</TabsTrigger><TabsTrigger value="year">Visão anual</TabsTrigger><TabsTrigger value="impostos">Impostos</TabsTrigger><TabsTrigger value="account">Minha conta</TabsTrigger></TabsList>
        <TabsContent value="month">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></Button><h2 className="w-44 text-center text-lg font-semibold">{months[month.getMonth()]} {month.getFullYear()}</h2><Button variant="outline" size="icon" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></Button></div><Button variant="outline" onClick={pdf}><Download />Relatório PDF</Button></div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Receita das reservas" value={brl(summary.gross)} hint="Após taxas de canal e limpeza" />
            <Metric label="Comissão de administração" value={brl(summary.adminFee)} hint={`${property.adminPct}% sobre a base das reservas`} />
            <Metric label="Repasse Anjo Host" value={brl(profit.payout)} hint="Antes dos custos pagos pelo proprietário" />
            <Metric label="Resultado líquido" value={brl(summary.net)} hint="Após comissão e todos os custos" highlight />
          </div>
          <section className="mt-8 border-b pb-7"><h3 className="text-xl font-semibold">Rentabilidade do mês</h3><p className="mt-2 text-muted-foreground">Em {months[month.getMonth()]?.toLowerCase()}, o apartamento deixou <strong className="text-foreground">{brl(summary.net)}</strong> para você.</p><div className="mt-5 grid grid-cols-2 gap-5 lg:grid-cols-4"><Detail label="Margem líquida" value={pct(profit.margin)} /><Detail label="Rendimento sobre o imóvel" value={pct(profit.yieldMonth)} /><Detail label="Comparado ao aluguel tradicional" value={brl(profit.vsRent ?? 0)} /><Detail label="Comparado ao mês anterior" value={brl(profit.vsPrev ?? 0)} /></div><div className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm text-muted-foreground"><span>Valor estimado do imóvel: {brl(property.saleValue)}</span><span>Aluguel tradicional: {brl(property.rent)}/mês</span></div></section>
          <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
            <section><h3 className="mb-4 flex items-center gap-2 text-xl font-semibold"><CalendarDays className="h-5 w-5" />Calendário de reservas</h3><div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(d => <span key={d} className="py-2">{d}</span>)}</div><div className="grid grid-cols-7 gap-1">{Array.from({ length: month.getDay() }, (_, i) => <div key={`blank-${i}`} />)}{Array.from({ length: summary.days }, (_, i) => { const entry = occupied.get(i + 1); return <Button key={i} variant="ghost" onClick={() => entry && setOpen(entry.r)} aria-label={`${i + 1}: ${entry ? entry.r.guest_name : "noite livre"}`} className={`h-20 min-w-0 flex-col items-start justify-start gap-1 overflow-hidden whitespace-normal border px-1.5 py-2 text-left ${entry ? "border-primary/40 bg-occupied" : "bg-muted/40"}`}><span className="text-sm">{i + 1}</span><span className="w-full truncate text-[10px]">{entry ? entry.start ? entry.r.guest_name : "Ocupado" : "Livre"}</span></Button>; })}</div><div className="mt-4 flex flex-wrap gap-4 text-sm"><span>Ocupação: <strong>{pct(summary.occupancy)}</strong> · {summary.booked} noites</span><span>Diária média: <strong>{brl(summary.adr)}</strong></span></div></section>
            <section><h3 className="text-xl font-semibold">Custos do mês</h3><div className="mt-4 divide-y">{costs.map(c => <div key={c.id} className="flex justify-between gap-4 py-3 text-sm"><div><p>{c.category}</p><p className="mt-1 text-xs text-muted-foreground">{c.kind === "fixed" ? "Fixo" : c.kind === "variable" ? "Variável" : "Excepcional"} · Anjohost</p></div><span className="shrink-0 font-medium">{brl(c.amount)}</span></div>)}</div><div className="mt-3 flex justify-between border-t pt-4 font-semibold"><span>Total</span><span>{brl(profit.costs)}</span></div><div className="mt-6 space-y-3 bg-muted p-4 text-sm"><Detail label="Custo por noite vazia" value={brl(summary.emptyNightCost)} /><Detail label="Custo por noite ocupada" value={brl(summary.occupiedNightCost)} /><p className="text-xs text-muted-foreground">Excepcionais entram somente no resultado mensal.</p></div></section>
          </div>
          <section className="mt-9 border-t pt-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-semibold">Reservas do mês</h3><Button variant={canceled ? "default" : "outline"} size="sm" onClick={() => setCanceled(!canceled)}>{canceled ? "Ver confirmadas" : `Ver canceladas (${monthReservations.filter(r => r.status === "canceled").length})`}</Button></div><p className="mb-4 text-sm text-muted-foreground">{canceled ? "Canceladas não entram na receita nem ocupam o calendário." : "Airbnb e diretas: mês do check-in. Booking, Expedia e Decolar: mês do check-out."}</p><div className="divide-y">{list.map(r => { const f = feeBreakdown(r, true, property.adminPct); return <Button key={r.id} variant="ghost" className="h-auto w-full flex-wrap justify-between gap-4 whitespace-normal rounded-none px-0 py-4 text-left" onClick={() => setOpen(r)}><div><p className="font-semibold">{r.guest_name}</p><p className="mt-1 text-xs text-muted-foreground">{shortDate(r.check_in)} a {shortDate(r.check_out)} · {r.channel}</p><p className="mt-2 text-xs text-muted-foreground">Pago pelo hóspede: {brl(f.guestPaid)} · Canal: {brl(f.channelFee)} · Limpeza: {brl(f.cleaning)}</p></div><div className="text-right"><span className={`block font-semibold ${canceled ? "text-destructive line-through" : "text-success"}`}>{brl(f.net)}</span><span className="text-xs text-muted-foreground">{canceled ? "Cancelada" : "Líquido da reserva"}</span></div></Button>; })}</div></section>
          <DemoPrecificador key={`${property.id}-${key}`} property={property} month={month} occupied={occupied} />
        </TabsContent>
        <TabsContent value="year"><h2 className="mb-5 text-xl font-semibold">Resultado anual · {month.getFullYear()}</h2><div className="mb-6 grid grid-cols-2 gap-3"><Metric label="Receita anual" value={brl(annual.reduce((s, a) => s + a.gross, 0))} /><Metric label="Resultado líquido anual" value={brl(annual.reduce((s, a) => s + a.net, 0))} highlight /></div><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><thead className="border-b text-left text-muted-foreground"><tr>{["Mês", "Receita", "Administração", "Custos", "Líquido", "Ocupação", ""].map((h, i) => <th key={i} className="px-2 py-3">{h}</th>)}</tr></thead><tbody>{annual.map((a, i) => <tr key={a.name} className="border-b"><td className="px-2 py-3 font-medium">{a.name}</td><td>{brl(a.gross)}</td><td>{brl(a.adminFee)}</td><td>{brl(a.fixed + a.variable + a.exceptional)}</td><td className="font-semibold text-success">{brl(a.net)}</td><td>{pct(a.occupancy)}</td><td><Button variant="ghost" size="icon" aria-label={`Abrir ${a.name}`} onClick={() => { setMonth(new Date(month.getFullYear(), i, 1)); setTab("month"); }}><ArrowUpRight /></Button></td></tr>)}</tbody></table></div></TabsContent>
        <TabsContent value="impostos"><OwnerTaxSim res={taxData.reservations} costs={taxData.costs} pct={property.adminPct} retain imoveis={demoProperties.length} /></TabsContent>
        <TabsContent value="account"><h2 className="mb-6 flex items-center gap-2 text-xl font-semibold"><UserRound />Minha conta demonstrativa</h2><div className="grid gap-8 md:grid-cols-2"><section className="space-y-5"><Detail label="Proprietária" value={demoAccount.name} /><Detail label="E-mail fictício" value={demoAccount.email} /><Detail label="Conta desde" value={demoAccount.since} /><Detail label="Apartamentos vinculados" value="3" /><Detail label="Perfil" value="Proprietário · Demonstração" /></section><section><h3 className="mb-3 font-semibold">Meus apartamentos</h3>{demoProperties.map(p => <Button key={p.id} variant="ghost" className="h-auto w-full justify-between whitespace-normal rounded-none border-b py-4 text-left" onClick={() => { setPid(p.id); setTab("month"); }}><span>{p.name}<span className="mt-1 block text-xs text-muted-foreground">{p.area} m² · Administração {p.adminPct}%</span></span><ArrowUpRight /></Button>)}</section></div></TabsContent>
      </Tabs>
    </main>
    <Dialog open={!!open} onOpenChange={v => { if (!v) setOpen(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>{open?.guest_name}</DialogTitle><DialogDescription>Reserva simulada · {open?.channel} · {open ? `${shortDate(open.check_in)} a ${shortDate(open.check_out)}` : ""}</DialogDescription></DialogHeader>{open && breakdown && <><div className="flex justify-between text-sm"><span className={open.status === "canceled" ? "text-destructive" : "text-success"}>{open.status === "canceled" ? "Cancelada · somente consulta" : "Confirmada"}</span><span>Competência: {(competenceOf(open) === "checkout" ? open.check_out : open.check_in).slice(0, 7).split("-").reverse().join("/")}</span></div><div className="space-y-3 border-y py-4"><Detail label="Valor pago pelo hóspede" value={brl(breakdown.guestPaid)} /><Detail label={`Taxa do canal (${breakdown.channelFeePct}%)`} value={`− ${brl(breakdown.channelFee)}`} /><Detail label="Limpeza paga pelo hóspede" value={`− ${brl(breakdown.cleaning)}`} /><Detail label="Base de cálculo" value={brl(breakdown.base)} /><Detail label={`Administração Anjo Host (${property.adminPct}%)`} value={`− ${brl(breakdown.adminFee)}`} /><div className="text-success"><Detail label="Líquido do proprietário" value={brl(breakdown.net)} /></div></div><p className="text-sm text-muted-foreground">{CHANNEL_INFO[breakdown.kind].explain}</p><p className="text-sm text-muted-foreground">{CLEANING_EXPLAIN}</p><p className="text-sm">Valor pago − canal − limpeza = base. Base − administração = líquido.</p></>}</DialogContent></Dialog>
  </div>;
}

function Metric({ label, value, hint, highlight = false }: { label: string; value: string; hint?: string; highlight?: boolean }) {
  return <div className={`min-w-0 rounded-lg border p-4 ${highlight ? "border-success/30 bg-success/10" : "bg-card"}`}><p className="text-sm text-muted-foreground">{label}</p><p className={`mt-3 break-words text-xl font-semibold sm:text-2xl ${highlight ? "text-success" : "text-foreground"}`}>{value}</p>{hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}</div>;
}
function Detail({ label, value }: { label: string; value: string }) { return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-sm"><span className="text-muted-foreground">{label}</span><strong className="break-words">{value}</strong></div>; }