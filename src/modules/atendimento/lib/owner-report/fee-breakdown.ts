// Copied verbatim from AnjoHost Investor Hub (src/lib/fee-breakdown.ts) — keep in sync so values match the owner panel.
import { cleaningWaived, effectiveValue, type Reservation } from "./finance";

export type ChannelKind = "airbnb" | "booking" | "expedia" | "decolar" | "anjohost" | "direct";

export const CHANNEL_INFO: Record<ChannelKind, { name: string; explain: string }> = {
  airbnb: {
    name: "Airbnb",
    explain: "O Airbnb cobra uma comissão por trazer o hóspede e já desconta esse valor antes de repassar o pagamento. O percentual varia por reserva, campanha e impostos sobre a comissão.",
  },
  booking: {
    name: "Booking.com",
    explain: "A Booking cobra comissão sobre a reserva. Ela pode subir em programas de visibilidade, como Preferred e Visibility Booster, que colocam o anúncio mais alto nas buscas.",
  },
  expedia: {
    name: "Expedia / Hoteis.com / Vrbo",
    explain: "O grupo Expedia cobra comissão sobre a reserva para divulgar o anúncio e trazer o hóspede. O percentual varia por reserva e campanha.",
  },
  decolar: {
    name: "Decolar",
    explain: "A Decolar cobra comissão sobre a reserva para divulgar o anúncio e trazer o hóspede.",
  },
  anjohost: {
    name: "Anjo Host (reserva direta)",
    explain: "Na reserva direta, a Anjo Host atua como canal, igual ao Airbnb e à Booking: cobra 10% sobre o valor da reserva pelo site, atendimento e venda.",
  },
  direct: {
    name: "Reserva direta",
    explain: "Reserva fechada sem plataforma intermediária: não há taxa de canal.",
  },
};

export const CLEANING_EXPLAIN = "A taxa de limpeza é cobrada do hóspede, por fora da diária, e custeia a limpeza, o enxoval e os insumos de cada troca de hóspede. O valor vem de cada reserva e pode variar por apartamento.";
export const CLEANING_WAIVED_EXPLAIN = "Quando a taxa de limpeza é maior que o valor da reserva, ela não é cobrada do proprietário.";

export function channelKind(channel: string | null | undefined): ChannelKind {
  const c = (channel ?? "").toLowerCase();
  if (/airbnb/.test(c)) return "airbnb";
  if (/booking/.test(c)) return "booking";
  if (/expedia|hoteis|hotels|vrbo/.test(c)) return "expedia";
  if (/decolar/.test(c)) return "decolar";
  if (/pms/.test(c) && /diret|site/.test(c)) return "anjohost";
  return "direct";
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export type FeeBreakdown = {
  kind: ChannelKind;
  guestPaid: number;
  channelFee: number;
  channelFeePct: number;
  cleaning: number;
  cleaningDeducted: boolean;
  cleaningWaived: boolean;
  adjustment: number;
  base: number;
  corrected: boolean;
  adminPct: number;
  adminFee: number;
  net: number;
};

/** Step-by-step explanation of how a reservation becomes the owner's net:
 *  guest paid − channel fee − cleaning fee (when Anjohost retains it and it is not larger than the payout) = base;
 *  base − administration = net. `adjustment` absorbs any gap between the stored base and the formula so the steps add up. */
export function feeBreakdown(r: Reservation, retainCleaning: boolean, adminPct: number): FeeBreakdown {
  const guestPaid = Number(r.total_value) || 0;
  const channelFee = Number(r.channel_fee ?? 0) || 0;
  const cleaning = Number(r.cleaning_fee ?? 0) || 0;
  const waived = retainCleaning && cleaningWaived(r);
  const deducted = retainCleaning && !waived;
  const base = effectiveValue(r, retainCleaning);
  const formula = guestPaid - channelFee - (deducted ? cleaning : 0);
  const adminFee = r2((base * adminPct) / 100);
  return {
    kind: channelKind(r.channel),
    guestPaid, channelFee, cleaning,
    channelFeePct: guestPaid > 0 ? r2((channelFee / guestPaid) * 100) : 0,
    cleaningDeducted: deducted,
    cleaningWaived: waived,
    adjustment: r2(base - formula),
    base,
    corrected: r.override_value != null,
    adminPct, adminFee,
    net: r2(base - adminFee),
  };
}
