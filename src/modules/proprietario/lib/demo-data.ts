import { baseFor, type Reservation, type Cost } from "./finance";

export const demoAccount = { name: "Marina Costa · Demonstração", email: "marina@example.com", since: "15/01/2025" };
export const demoProperties = [
  { id: "demo-copa", name: "Copacabana · Apartamento 101", neighborhood: "Copacabana", area: 42, adminPct: 20, saleValue: 680000, rent: 2900, rating: 4.92, reviews: 86, contract: "15/01/2025", cleaning: 150 },
  { id: "demo-ipa", name: "Ipanema · Apartamento 202", neighborhood: "Ipanema", area: 65, adminPct: 18, saleValue: 1120000, rent: 4600, rating: 4.96, reviews: 124, contract: "01/03/2025", cleaning: 220 },
  { id: "demo-bota", name: "Botafogo · Studio 303", neighborhood: "Botafogo", area: 30, adminPct: 20, saleValue: 420000, rent: 2100, rating: 4.87, reviews: 57, contract: "01/06/2025", cleaning: 120 },
];
export type DemoProperty = typeof demoProperties[number];
const names = ["Ana Martins", "Rafael Lima", "Sofia Duarte", "Pedro Almeida", "Camila Rocha", "Lucas Ferreira", "Beatriz Nunes"];
const channels = ["Airbnb", "Booking.com", "Direta (Guesty)", "Expedia", "Decolar", "Airbnb", "Booking.com"];
const round = (n: number) => Math.round(n * 100) / 100;
const date = (year: number, month: number, day: number) => {
  const d = new Date(year, month, day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Local-only fixtures: these IDs never reference production records. */
export function demoData(property: DemoProperty, year: number) {
  const reservations: Reservation[] = [];
  const costs: Cost[] = [];
  const factor = property.area / 42;
  for (let y = year - 1; y <= year + 1; y++) {
    for (let m = 0; m < 12; m++) {
      const seasonal = 1 + ((m + 3) % 5) * 0.065;
      for (let i = 0; i < 7; i++) {
        const channel = channels[i] ?? "Airbnb";
        const checkIn = i === 6 ? 29 : 1 + i * 4;
        const nights = i === 6 ? 4 : 3;
        const total = round((930 + i * 105) * factor * seasonal);
        const channelFee = round(total * (channel.includes("Direta") ? 0.1 : channel.includes("Airbnb") ? 0.15 : 0.18));
        const cleaning = property.cleaning + (i === 3 ? 30 : 0);
        reservations.push({ id: `${property.id}-${y}-${m}-${i}`, property_id: property.id, guest_name: names[i] ?? "Hóspede demo", check_in: date(y, m, checkIn), check_out: date(y, m, checkIn + nights), total_value: total, channel_fee: channelFee, cleaning_fee: cleaning, base_value: baseFor(total, cleaning, channelFee), status: "booked", channel, stays_id: null, override_value: null, override_note: null });
      }
      reservations.push({ id: `${property.id}-${y}-${m}-canceled`, property_id: property.id, guest_name: "Fernanda Gomes", check_in: date(y, m, 10), check_out: date(y, m, 13), total_value: 1200, channel_fee: 180, cleaning_fee: property.cleaning, base_value: baseFor(1200, property.cleaning, 180), status: "canceled", channel: "Airbnb", stays_id: null, override_value: null, override_note: null });
      const items = [
        ["fixed", "Condomínio", round(580 * factor)], ["fixed", "IPTU", round(110 * factor)], ["fixed", "Internet", 99],
        ["variable", "Energia elétrica", round((165 + m * 6) * factor)], ["variable", "Água e gás", round(85 * factor)],
        ["exceptional", "Manutenção: revisão do ar-condicionado", m % 3 === 1 ? round(180 * factor) : 0],
      ] as const;
      for (const [kind, category, amount] of items) {
        if (!amount) continue;
        costs.push({ id: `${property.id}-${y}-${m}-${category}`, property_id: property.id, month: date(y, m, 1), kind, category, amount, created_by: "demo-team" });
      }
    }
  }
  return { reservations, costs };
}