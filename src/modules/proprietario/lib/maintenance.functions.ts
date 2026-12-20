import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

/** Master uploads a general sporadic-maintenance sheet; AI assigns each row to an apartment as an exceptional cost. */
export const parseMaintenanceSheet = createServerFn({ method: "POST" })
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
        reasoning: { effort: "low" },
        input: [
          {
            role: "system",
            content:
              "Você recebe uma planilha geral de manutenções esporádicas de vários apartamentos de aluguel por temporada. Para cada manutenção, associe o apartamento ao id da lista (por nome, código, número ou endereço aproximado; ex.: 'SUH Copacabana 104' = 'Copa 104'). Se uma linha cobrir vários apartamentos, crie uma linha por apartamento dividindo o valor igualmente, a não ser que a planilha indique o valor de cada um. Data em AAAA-MM-DD (planilhas brasileiras usam DD/MM/AAAA). Valor em reais como número positivo. description: resumo curto do serviço (ex.: 'Conserto ar-condicionado'). Se não identificar o apartamento, use property_id vazio. Ignore cabeçalhos e totais.",
          },
          { role: "user", content: `Apartamentos:\n${JSON.stringify(props)}\n\nPlanilha (CSV):\n${data.csv}` },
        ],
        tools: [{
          type: "function",
          name: "manutencoes",
          strict: true,
          parameters: {
            type: "object",
            additionalProperties: false,
            properties: {
              rows: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    property_id: { type: "string" }, property_label: { type: "string" },
                    date: { type: "string" }, description: { type: "string" }, amount: { type: "number" },
                  },
                  required: ["property_id", "property_label", "date", "description", "amount"],
                },
              },
            },
            required: ["rows"],
          },
        }],
        tool_choice: { type: "function", name: "manutencoes" },
      }),
    });
    if (res.status === 429) throw new Error("IA ocupada, tente de novo em instantes");
    if (res.status === 402) throw new Error("Créditos de IA esgotados no workspace");
    if (!res.ok) throw new Error(`IA [${res.status}]: ${(await res.text()).slice(0, 200)}`);
    const j = await res.json();
    const args = (j.output ?? []).find((o: { type: string }) => o.type === "function_call")?.arguments;
    const rows = (JSON.parse(args ?? "{}").rows ?? []) as Array<Record<string, unknown>>;
    const ids = new Set((props ?? []).map((p) => p.id));
    return {
      rows: rows.map((r) => ({
        property_id: ids.has(String(r["property_id"])) ? String(r["property_id"]) : "",
        property_label: String(r["property_label"] ?? ""),
        date: String(r["date"] ?? "").slice(0, 10),
        description: String(r["description"] ?? "Manutenção").slice(0, 200),
        amount: Math.abs(Number(r["amount"] ?? 0)) || 0,
      })),
    };
  });

const Row = z.object({ property_id: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), description: z.string().min(1).max(200), amount: z.number().positive() });

export const insertMaintenance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ rows: z.array(Row).min(1).max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Acesso restrito ao master");
    const { error } = await context.supabase.from("property_costs").insert(
      data.rows.map((r) => ({ property_id: r.property_id, month: `${r.date.slice(0, 7)}-01`, kind: "exceptional", category: `Manutenção: ${r.description}`, amount: r.amount })),
    );
    if (error) throw new Error(error.message);
    return { count: data.rows.length };
  });
