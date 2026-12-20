import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/operacao/integrations/supabase/auth-middleware";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export type PmsSyncResult =
  | { ok: true; imported: number; lastSyncedAt: string }
  | { ok: false; error: string };

export const syncPmsCheckins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ from: dateStr, to: dateStr }).parse(input))
  .handler(async ({ data, context }): Promise<PmsSyncResult> => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { ok: false, error: "Sem permissão." };

    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { syncPmsRange, recordSync, PmsError } = await import("./pms.server");

    try {
      const imported = await syncPmsRange(context.supabase, supabaseAdmin, data.from, data.to);
      await recordSync(supabaseAdmin, null);
      return { ok: true, imported, lastSyncedAt: new Date().toISOString() };
    } catch (e) {
      const message =
        e instanceof PmsError || e instanceof Error ? e.message : "Falha ao sincronizar com o PMS.";
      console.error("PMS sync failed:", e);
      await recordSync(supabaseAdmin, message);
      return { ok: false, error: message };
    }
  });

export const getPmsStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { configured: false, lastSyncedAt: null, lastError: null };
    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("integration_state")
      .select("last_synced_at, last_error")
      .eq("provider", "pms")
      .maybeSingle();
    return {
      configured: Boolean(process.env["PMS_CLIENT_ID"] && process.env["PMS_CLIENT_SECRET"]),
      lastSyncedAt: data?.last_synced_at ?? null,
      lastError: data?.last_error ?? null,
    };
  });

export type PmsCanalResult =
  | { ok: true; listings: number; stays: number }
  | { ok: false; error: string };

/** Refreshes Pms apartments and the guests staying now / in the next 14 days. */
export const refreshPmsCanal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PmsCanalResult> => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { ok: false, error: "Sem permissão." };
    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { syncPmsCanal } = await import("./pms.server");
    try {
      const r = await syncPmsCanal(supabaseAdmin);
      return { ok: true, ...r };
    } catch (e) {
      console.error("PMS stays sync failed:", e);
      return { ok: false, error: e instanceof Error ? e.message : "Falha ao atualizar do PMS." };
    }
  });
