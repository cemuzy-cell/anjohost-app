import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Chamadas do navegador para o servidor (exigem login). A chave da Channex nunca vai para o navegador.

type SyncResult = { [k: string]: string | number | null };

function fail(e: unknown) {
  return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
}

export const channexConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { listingId: string; appUrl: string }) => ({ listingId: String(d.listingId), appUrl: String(d.appUrl) }))
  .handler(async ({ data }) => {
    try {
      const { connectListing, processQueue } = await import("./channex.server");
      await connectListing(data.listingId, data.appUrl);
      const r = await processQueue();
      return { ok: true as const, result: JSON.parse(JSON.stringify(r)) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });

export const channexEnqueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { reason: string; items: { listingId: string; from: string; to: string; fields: string[] }[] }) => d)
  .handler(async ({ data }) => {
    try {
      const { enqueue, processQueue } = await import("./channex.server");
      for (const it of data.items)
        await enqueue([it.listingId], it.from, it.to, data.reason, it.fields as import("./channex.server").AriField[]);
      const r = await processQueue();
      return { ok: true as const, result: JSON.parse(JSON.stringify(r)) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });

export const channexProcessQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const { processQueue } = await import("./channex.server");
      return { ok: true as const, result: JSON.parse(JSON.stringify(await processQueue())) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });

export const channexFullSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const { fullSync } = await import("./channex.server");
      return { ok: true as const, result: JSON.parse(JSON.stringify(await fullSync())) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });

export const channexPullBookings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const { pullBookings } = await import("./channex.server");
      return { ok: true as const, result: JSON.parse(JSON.stringify(await pullBookings())) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });
