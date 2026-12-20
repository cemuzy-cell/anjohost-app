import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";
import { baseFor } from "@/modules/proprietario/lib/finance";

const Row = z.object({
  property_id: z.string().uuid(),
  guest_name: z.string().nullable(),
  check_in: z.string(),
  check_out: z.string(),
  total_value: z.number(),
  cleaning_fee: z.number().optional(),
  channel_fee: z.number().optional(),
  channel: z.string().nullable().optional(),
});

export const parseReservationSheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ csv: z.string().max(200_000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Acesso restrito ao master");
    const { data: props } = await context.supabase.from("properties").select("id, name, stays_listing_id, neighborhood");
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("IA não configurada");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        input: [
          {
            role: "system",
            content:
              "Você converte planilhas de reservas de aluguel por temporada em registros. Para cada reserva, associe o apartamento ao id da lista (por nome, código ou endereço aproximado). Datas em AAAA-MM-DD (planilhas brasileiras usam DD/MM/AAAA). Valor total em reais como número (total pago pelo hóspede). Separe SEMPRE a taxa de limpeza (cleaning_fee) e a taxa/comissão do canal (channel_fee: comissão Airbnb, Booking, Decolar etc.) em reais; se a planilha só trouxer percentual, calcule em reais; se não houver a informação, use 0. Se a planilha trouxer apenas o valor líquido de repasse (já sem limpeza e taxa), coloque-o em total_value e taxas 0. Mantenha as datas EXATAMENTE como na planilha (não subtraia nem some dias). Colunas como total_payout/repasse do Airbnb já vêm sem a comissão do canal: nesse caso channel_fee = 0. Identifique o canal (Airbnb, Booking.com, Decolar, Direto) em channel. Se não identificar o apartamento, use property_id vazio. Ignore linhas de total/cabeçalho.",
          },
          { role: "user", content: `Apartamentos:\n${JSON.stringify(props)}\n\nPlanilha (CSV):\n${data.csv}` },
        ],
        tools: [{
          type: "function",
            name: "reservas",
            parameters: {
              type: "object",
              properties: {
                rows: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      property_id: { type: "string" }, property_label: { type: "string" },
                      guest_name: { type: "string" }, check_in: { type: "string" }, check_out: { type: "string" },
                      total_value: { type: "number" }, cleaning_fee: { type: "number" }, channel_fee: { type: "number" }, channel: { type: "string" },
                    },
                    required: ["property_id", "property_label", "check_in", "check_out", "total_value", "cleaning_fee", "channel_fee"],
                  },
                },
              },
              required: ["rows"],
            },
        }],
        tool_choice: { type: "function", name: "reservas" },
      }),
    });
    if (res.status === 429) throw new Error("IA ocupada, tente de novo em instantes");
    if (res.status === 402) throw new Error("Créditos de IA esgotados no workspace");
    if (!res.ok) throw new Error(`IA [${res.status}]: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    const args = (j.output ?? []).find((o: { type: string }) => o.type === "function_call")?.arguments;
    const rows = (JSON.parse(args ?? "{}").rows ?? []) as Array<{ property_id?: unknown; property_label?: unknown; guest_name?: unknown; check_in?: unknown; check_out?: unknown; total_value?: unknown; cleaning_fee?: unknown; channel_fee?: unknown; channel?: unknown }>;
    const ids = new Set((props ?? []).map((p) => p.id));
    return {
      rows: rows.map((r) => ({
        property_id: ids.has(String(r.property_id)) ? String(r.property_id) : "",
        property_label: String(r.property_label ?? ""),
        guest_name: r.guest_name ? String(r.guest_name) : null,
        check_in: String(r.check_in ?? ""),
        check_out: String(r.check_out ?? ""),
        total_value: Number(r.total_value ?? 0),
        cleaning_fee: Number(r.cleaning_fee ?? 0) || 0,
        channel_fee: Number(r.channel_fee ?? 0) || 0,
        channel: r.channel ? String(r.channel) : null,
      })),
    };
  });

export const insertReservations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ rows: z.array(Row).min(1).max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Acesso restrito ao master");
    const pids = [...new Set(data.rows.map((r) => r.property_id))];
    const { data: existing } = await context.supabase.from("reservations").select("property_id, check_in, check_out, cleaning_fee, stays_id").in("property_id", pids);
    const day = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86400000;
    const defaultCleaning = new Map<string, number>();
    for (const e of existing ?? []) if (e.stays_id && Number(e.cleaning_fee) > 0) defaultCleaning.set(e.property_id, Number(e.cleaning_fee));
    const fresh = data.rows.filter((r) => !(existing ?? []).some((e) => e.property_id === r.property_id && day(e.check_in, r.check_in) <= 1 && day(e.check_out, r.check_out) <= 1));
    if (!fresh.length) return { count: 0, skipped: data.rows.length };
    const { error } = await context.supabase.from("reservations").insert(
      fresh.map((r) => {
        const isDirect = /direct|direto/i.test(r.channel ?? "");
        const cleaning = r.cleaning_fee || (r.total_value > 0 && !isDirect ? defaultCleaning.get(r.property_id) ?? 0 : 0);
        const fee = r.channel_fee ?? 0;
        return { ...r, cleaning_fee: cleaning, channel_fee: fee, channel: r.channel ?? null, base_value: baseFor(r.total_value, cleaning, fee), status: "manual", synced_at: new Date().toISOString() };
      }),
    );
    if (error) throw new Error(error.message);
    return { count: fresh.length, skipped: data.rows.length - fresh.length };
  });
