// Owner monthly report: apartment list and month data come from Investor Hub (server-side, key never in the browser).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/atendimento/integrations/supabase/auth-middleware";
import { MONTH_RE, linkedPropertyIds, suggestProperties, type HubLink } from "@/modules/atendimento/lib/owner-report-rules";

type Fail = { ok: false; error: string; notConnected?: boolean };

async function assertApproved(ctx: { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string }) {
  const [{ data: approved }, { data: demo, error }] = await Promise.all([
    ctx.supabase.rpc("is_approved", { _user_id: ctx.userId }),
    ctx.supabase.rpc("is_demo", { _user_id: ctx.userId }),
  ]);
  return Boolean(approved) && !error && demo === false;
}

export const listOwnerProperties = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ conversationId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await assertApproved(context))) return { ok: false, error: "Seu acesso ainda não foi aprovado." } as Fail;
    const [{ data: conv }, { data: links }] = await Promise.all([
      context.supabase.from("conversations").select("contact_name, listing_name").eq("id", data.conversationId).maybeSingle(),
      context.supabase.from("conversation_hub_links").select("kind, hub_id").eq("conversation_id", data.conversationId),
    ]);
    const apps = await import("@/modules/atendimento/lib/anjohost-apps.server");
    try {
      const props = await apps.investProperties();
      // Apartments the team linked to this chat come first; otherwise guess from the contact's name.
      const linked = linkedPropertyIds((links ?? []) as HubLink[], props);
      return {
        ok: true as const,
        properties: props.map((p) => ({ id: p.id, name: p.name, owners: p.owners, ownerIds: p.ownerIds })),
        linked,
        suggested: linked.length ? linked : suggestProperties(conv?.contact_name, conv?.listing_name, props),
      };
    } catch (e) {
      return {
        ok: false,
        notConnected: apps.isNotConnected(e),
        error: e instanceof Error ? e.message : "Não foi possível falar com o Investor Hub",
      } as Fail;
    }
  });

const num = z.coerce.number();
const reportSchema = z.object({
  property: z.object({
    id: z.string(),
    name: z.string(),
    admin_fee_pct: num,
    retain_cleaning_fee: z.boolean(),
    traditional_rent: num.nullable().optional(),
  }),
  owner_name: z.string().nullable().optional(),
  reservations: z.array(
    z.object({
      id: z.string(),
      property_id: z.string(),
      guest_name: z.string().nullable(),
      check_in: z.string(),
      check_out: z.string(),
      total_value: num,
      override_value: num.nullable(),
      override_note: z.string().nullable(),
      status: z.string().nullable(),
      canal_id: z.string().nullable(),
      channel: z.string().nullable().default(null),
      base_value: num.nullable().default(null),
      cleaning_fee: num.nullable().default(null),
      channel_fee: num.nullable().default(null),
    }),
  ),
  costs: z.array(
    z.object({
      id: z.string(),
      property_id: z.string(),
      month: z.string(),
      kind: z.string(),
      category: z.string(),
      amount: num,
    }),
  ),
});

export type OwnerReportData = z.infer<typeof reportSchema>;

export const getOwnerReportData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ propertyId: z.string().uuid(), month: z.string().regex(MONTH_RE) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!(await assertApproved(context))) return { ok: false, error: "Seu acesso ainda não foi aprovado." } as Fail;
    const apps = await import("@/modules/atendimento/lib/anjohost-apps.server");
    try {
      const raw = await apps.investMonthlyReport(data.propertyId, data.month);
      const parsed = reportSchema.safeParse(raw);
      if (!parsed.success) {
        console.error("Investor Hub monthly-report: unexpected shape", parsed.error.issues.slice(0, 3));
        return { ok: false, error: "O Investor Hub respondeu num formato inesperado." } as Fail;
      }
      return { ok: true as const, report: parsed.data };
    } catch (e) {
      return {
        ok: false,
        notConnected: apps.isNotConnected(e),
        error: apps.isNotConnected(e)
          ? "O Investor Hub ainda não tem a função de relatório do mês."
          : e instanceof Error
            ? e.message
            : "Não foi possível falar com o Investor Hub",
      } as Fail;
    }
  });
