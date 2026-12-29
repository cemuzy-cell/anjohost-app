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
  .inputValidator((d?: { reimportar?: boolean }) => ({ reimportar: !!d?.reimportar }))
  .handler(async ({ data }) => {
    try {
      const { pullBookings } = await import("./channex.server");
      return { ok: true as const, result: JSON.parse(JSON.stringify(await pullBookings({ reimportar: data.reimportar }))) as SyncResult };
    } catch (e) {
      return fail(e);
    }
  });

/** Envia as regras de reserva (hospede extra, margem por canal, estadia minima, dias sem entrada/saida). */
export const channexSyncRegras = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { listingIds: string[] }) => ({ listingIds: (d.listingIds ?? []).map(String).slice(0, 100) }))
  .handler(async ({ data, context }) => {
    try {
      // so imoveis que o usuario enxerga (RLS do cliente atual)
      const { data: vis } = await (context.supabase as unknown as { from: (t: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
        .from("ch_listings")
        .select("id")
        .in("id", data.listingIds)
        .not("channex_rate_plan_id", "is", null);
      const ids = ((vis ?? []) as { id: string }[]).map((x) => x.id);
      if (!ids.length) return { ok: false as const, error: "Nenhum imóvel conectado à Channex." };
      const { syncTarifas, processQueue } = await import("./channex.server");
      const feitos: unknown[] = [];
      const erros: string[] = [];
      for (const id of ids) {
        try {
          feitos.push(await syncTarifas(id));
        } catch (e) {
          erros.push(e instanceof Error ? e.message : String(e));
        }
      }
      const q = await processQueue().catch((e: unknown) => ({ erro: e instanceof Error ? e.message : String(e) }));
      return { ok: true as const, result: JSON.parse(JSON.stringify({ feitos, erros, fila: q })) as { feitos: { imovel: string; ocupacoes: number; canais: { canal: string; markup: number }[] }[]; erros: string[] } };
    } catch (e) {
      return fail(e);
    }
  });
