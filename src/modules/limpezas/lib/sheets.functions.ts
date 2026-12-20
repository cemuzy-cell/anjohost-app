import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";

async function staffRoles(supabase: { from: (t: "user_roles") => any }, userId: string) {
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  return ((data ?? []) as { role: string }[]).map((r) => r.role);
}

/** Supervisors and Masters can run the billing spreadsheet sync on demand. */
export const syncSheetNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const r = await staffRoles(context.supabase, context.userId);
    if (!r.includes("supervisor") && !r.includes("master")) throw new Error("Sem permissão");
    const { runSheetSync } = await import("./sheets.server");
    return runSheetSync();
  });

/** Master links the month's billing spreadsheet (validates access first). */
export const saveSheetLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { link: string }) => {
    const link = String(d?.link ?? "").trim();
    if (!link || link.length > 500) throw new Error("Cole o link da planilha.");
    return { link };
  })
  .handler(async ({ data, context }) => {
    const r = await staffRoles(context.supabase, context.userId);
    if (!r.includes("master")) throw new Error("Apenas o Master pode trocar a planilha.");
    const { readSpreadsheetMeta, spreadsheetIdFrom } = await import("./sheets.server");
    const id = spreadsheetIdFrom(data.link);
    const meta = await readSpreadsheetMeta(id);
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    await supabaseAdmin.from("sheet_sync").upsert({ id: 1, spreadsheet_id: id, title: meta.title, month: meta.month, updated_at: new Date().toISOString() });
    return { title: meta.title, month: meta.month, tabs: meta.tabs.map((t) => t.title) };
  });
