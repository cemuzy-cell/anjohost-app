// Copied from AnjoHost Investor Hub (src/lib/report.ts) so the PDF matches the owner panel exactly.
// Only change: returns the file instead of saving it, so the screen can offer a "Baixar" button.
import { locale } from "@/lib/i18n";
import { brl, monthKey, monthSummary, channelLabel, type Cost, type Reservation } from "./finance";
import { CHANNEL_INFO, CLEANING_EXPLAIN, CLEANING_WAIVED_EXPLAIN, feeBreakdown } from "./fee-breakdown";

const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
/** Built-in PDF fonts only cover Latin characters; other alphabets would print as garbage. */
const pdfName = (n: string | null) => (n && /^[\u0000-\u00ff]+$/.test(n) ? n : "Hóspede");

export async function buildMonthlyReport(opts: {
  propertyName: string; ownerName?: string | null | undefined; month: Date; adminPct: number;
  reservations: Reservation[]; costs: Cost[]; rent: number; retain?: boolean;
}): Promise<{ blob: Blob; filename: string }> {
  const { jsPDF } = await import("jspdf");
  const { propertyName, month, adminPct, reservations, costs } = opts;
  const sum = monthSummary(month, reservations, costs, adminPct, opts.retain ?? true);
  const rows = reservations
    .filter((r) => r.status !== "canceled")
    .map((r) => ({ r, v: monthSummary(month, [r], [], adminPct, opts.retain ?? true).gross }))
    .filter((x) => x.v > 0.005);
  const mk = monthKey(month);
  const mc = costs.filter((c) => c.month.slice(0, 10) === mk);

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, L = 15, R = W - 15;
  let y = 0;
  const orange: [number, number, number] = [232, 119, 34];
  const ensure = (h: number) => { if (y + h > 280) { doc.addPage(); y = 20; } };
  const line = (k: string, v: string, bold = false) => {
    ensure(7); doc.setFont("helvetica", bold ? "bold" : "normal"); doc.text(k, L, y); doc.text(v, R, y, { align: "right" }); y += 6;
  };
  const section = (t: string) => {
    ensure(14); y += 4; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...orange); doc.text(t, L, y);
    doc.setTextColor(0); doc.setFontSize(10); y += 2; doc.setDrawColor(220); doc.line(L, y, R, y); y += 6;
  };

  doc.setFillColor(35, 31, 32); doc.rect(0, 0, W, 32, "F");
  doc.setTextColor(...orange); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text("Anjo Host", L, 14);
  doc.setTextColor(255); doc.setFontSize(11); doc.setFont("helvetica", "normal");
  doc.text(`Relatório mensal — ${MONTHS[month.getMonth()]} ${month.getFullYear()}`, L, 22);
  doc.text(propertyName, R, 14, { align: "right" });
  if (opts.ownerName) doc.text(opts.ownerName, R, 22, { align: "right" });
  doc.setTextColor(0); doc.setFontSize(10); y = 42;

  section("Resumo");
  line("Receita bruta de reservas", brl(sum.gross));
  line(`Taxa de administração (${adminPct}%)`, `- ${brl(sum.adminFee)}`);
  line("Custos fixos", `- ${brl(sum.fixed)}`);
  line("Custos variáveis", `- ${brl(sum.variable)}`);
  if (sum.exceptional) line("Custos excepcionais", `- ${brl(sum.exceptional)}`);
  doc.setDrawColor(200); doc.line(L, y - 3, R, y - 3); y += 1;
  line("Resultado líquido", brl(sum.net), true);
  line("Ocupação", `${Math.round(sum.occupancy * 100)}% (${sum.booked}/${sum.days} noites)`);
  line("Diária média", brl(sum.adr));
  line("Custo da noite vazia (fixos ÷ dias)", brl(sum.emptyNightCost));
  line("Custo da noite ocupada (fixos + variáveis ÷ dias)", brl(sum.occupiedNightCost));
  if (opts.rent > 0) line("Comparativo aluguel tradicional", `${sum.net >= opts.rent ? "+" : ""}${brl(sum.net - opts.rent)}`);

  section("Reservas do mês");
  if (!rows.length) line("Nenhuma reserva com receita neste mês", "");
  const retain = opts.retain ?? true;
  const short = (s: string) => { const [yy = "", mm = "", dd = ""] = s.slice(0, 10).split("-"); return `${dd}/${mm}/${yy.slice(2)}`; };
  const head = () => {
    ensure(12); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    doc.text("Hóspede", L, y); doc.text("Período", 52, y); doc.text("Canal", 82, y);
    doc.text("Pago hóspede", 132, y, { align: "right" }); doc.text("Taxa canal", 152, y, { align: "right" });
    doc.text("Limpeza", 170, y, { align: "right" }); doc.text("Base", R, y, { align: "right" }); y += 5;
    doc.setFont("helvetica", "normal");
  };
  if (rows.length) head();
  let adjustedAny = false;
  const usedKinds = new Set<string>();
  for (const { r, v } of rows) {
    if (y + 6 > 280) { doc.addPage(); y = 20; head(); }
    const fb = feeBreakdown(r, retain, adminPct);
    usedKinds.add(fb.kind);
    if (Math.abs(fb.adjustment) >= 0.01) adjustedAny = true;
    doc.setFontSize(8);
    doc.text(pdfName(r.guest_name).slice(0, 22), L, y);
    doc.text(`${short(r.check_in)} - ${short(r.check_out)}`, 52, y);
    doc.text(channelLabel(r).replace(/\s*\((exportada )?Pms\)/i, " (PMS)").slice(0, 20), 82, y);
    doc.text(brl(fb.guestPaid), 132, y, { align: "right" });
    doc.text(fb.channelFee > 0 ? `- ${brl(fb.channelFee)}` : brl(0), 152, y, { align: "right" });
    doc.text(fb.cleaningDeducted ? `- ${brl(fb.cleaning)}` : fb.cleaningWaived ? "não cobrada" : `${brl(fb.cleaning)}*`, 170, y, { align: "right" });
    doc.text(`${brl(v)}${Math.abs(fb.adjustment) >= 0.01 ? " ¹" : ""}`, R, y, { align: "right" }); y += 5;
  }
  doc.setFontSize(10);

  section("Como cada reserva é calculada");
  const para = (t: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(t, R - L) as string[];
    ensure(lines.length * 4 + 2); doc.text(lines, L, y); y += lines.length * 4 + 1.5;
  };
  para(`Valor pago pelo hóspede - taxa do canal - taxa de limpeza = base de cálculo. Base de cálculo - taxa de administração (${adminPct}%) = líquido do proprietário.`, true);
  para(`Taxa de limpeza: ${CLEANING_EXPLAIN} ${retain ? CLEANING_WAIVED_EXPLAIN : "* No seu contrato a taxa de limpeza permanece na base de cálculo."}`);
  for (const k of usedKinds) { const c = CHANNEL_INFO[k as keyof typeof CHANNEL_INFO]; para(`Taxa do canal — ${c.name}: ${c.explain}`); }
  para("Comissão de administração: é a única parcela que remunera a gestão da Anjo Host e incide sobre a base de cálculo, nunca sobre as taxas.");
  if (adjustedAny) para("¹ Base ajustada ou corrigida pela Anjo Host após conferência da reserva.");
  doc.setFontSize(10);

  section("Custos");
  if (!mc.length) line("Nenhum custo lançado", "");
  for (const c of mc) line(`${c.category} (${c.kind === "fixed" ? "fixo" : c.kind === "exceptional" ? "excepcional" : "variável"})`, brl(Number(c.amount)));

  y += 3; ensure(8); doc.setFontSize(8); doc.setTextColor(120);
  doc.text("Airbnb e diretas contam no mês do check-in; Booking, Expedia e Decolar no mês do check-out.", L, y);
  doc.text(`Gerado em ${new Date().toLocaleDateString(locale())}`, L, y + 4);

  return {
    blob: doc.output("blob"),
    filename: `Anjohost_${propertyName.replace(/[^\w]+/g, "_")}_${mk.slice(0, 7)}.pdf`,
  };
}
