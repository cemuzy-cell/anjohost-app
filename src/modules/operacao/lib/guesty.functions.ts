import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/operacao/integrations/supabase/auth-middleware";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export type GuestySyncResult =
  | { ok: true; imported: number; lastSyncedAt: string }
  | { ok: false; error: string };

export const syncGuestyCheckins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ from: dateStr, to: dateStr }).parse(input))
  .handler(async ({ data, context }): Promise<GuestySyncResult> => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { ok: false, error: "Sem permissão." };

    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { syncGuestyRange, recordSync, GuestyError } = await import("./guesty.server");

    try {
      const imported = await syncGuestyRange(context.supabase, supabaseAdmin, data.from, data.to);
      await recordSync(supabaseAdmin, null);
      return { ok: true, imported, lastSyncedAt: new Date().toISOString() };
    } catch (e) {
      const message =
        e instanceof GuestyError || e instanceof Error ? e.message : "Falha ao sincronizar com a Guesty.";
      console.error("Guesty sync failed:", e);
      await recordSync(supabaseAdmin, message);
      return { ok: false, error: message };
    }
  });

export const getGuestyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { configured: false, lastSyncedAt: null, lastError: null };
    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("integration_state")
      .select("last_synced_at, last_error")
      .eq("provider", "guesty")
      .maybeSingle();
    return {
      configured: Boolean(process.env["GUESTY_CLIENT_ID"] && process.env["GUESTY_CLIENT_SECRET"]),
      lastSyncedAt: data?.last_synced_at ?? null,
      lastError: data?.last_error ?? null,
    };
  });

export type GuestyStaysResult =
  | { ok: true; listings: number; stays: number }
  | { ok: false; error: string };

/** Refreshes Guesty apartments and the guests staying now / in the next 14 days. */
export const refreshGuestyStays = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GuestyStaysResult> => {
    const { data: isStaff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!isStaff) return { ok: false, error: "Sem permissão." };
    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { syncGuestyStays } = await import("./guesty.server");
    try {
      const r = await syncGuestyStays(supabaseAdmin);
      return { ok: true, ...r };
    } catch (e) {
      console.error("Guesty stays sync failed:", e);
      return { ok: false, error: e instanceof Error ? e.message : "Falha ao atualizar da Guesty." };
    }
  });
