import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";
import type { BlockProp, BlockRow } from "./blocks.server";

type Row = BlockRow;
type Prop = BlockProp;

async function pushBlock(row: Row, prop: Prop) {
  const m = await import("./blocks.server");
  return m.pushBlock(row, prop);
}

const input = z.object({
  property_id: z.string().uuid(),
  kind: z.enum(["own_use", "owner_booking"]),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests_count: z.number().int().min(1).max(50).nullable(),
  guest_full_name: z.string().max(200).nullable(),
  guest_phone: z.string().max(40).nullable(),
  note: z.string().max(500).nullable(),
});

export const createOwnerBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    if (data.end_date <= data.start_date) throw new Error("A saída deve ser depois da entrada");
    // RLS garante que só o dono (ou master) acessa o imóvel
    const { data: prop } = await context.supabase.from("properties").select("id, stays_listing_id, guesty_listing_id").eq("id", data.property_id).maybeSingle();
    if (!prop) throw new Error("Imóvel não encontrado");
    const { data: row, error } = await context.supabase.from("owner_blocks").insert({ ...data, created_by: context.userId }).select("*").single();
    if (error || !row) throw new Error(error?.message ?? "Erro ao salvar");
    const r = await pushBlock(row as Row, prop);
    if (r.guesty) return { synced: true, error: null };
    const busy = r.errors.find((m) => m.startsWith("Datas já ocupadas"));
    return { synced: false, error: busy ? `${busy}. A Anjo Host vai verificar com você.` : "Pedido salvo, mas não foi possível bloquear na Guesty agora; a Anjo Host foi avisada" };
  });

async function requireAdmin(context: { supabase: { rpc: (...a: never[]) => unknown }; userId: string }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (context.supabase as any).rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Acesso restrito ao master");
}

export const retryOwnerBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as never);
    const { data: b } = await context.supabase.from("owner_blocks").select("*, properties(stays_listing_id, guesty_listing_id)").eq("id", data.id).single();
    if (!b) throw new Error("Bloqueio não encontrado");
    const prop = b.properties as Prop | null;
    if (!prop) throw new Error("Imóvel não encontrado");
    const r = await pushBlock(b as unknown as Row, prop);
    if (!r.guesty && r.errors.length) throw new Error(r.errors[0]);
    return { guesty: r.guesty, stays: r.stays };
  });

/** Master cancels an owner block: releases the dates in Guesty and removes the request (Stays blocks are released by hand). */
export const cancelOwnerBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await requireAdmin(context as never);
    const { data: b } = await context.supabase.from("owner_blocks").select("*").eq("id", data.id).single();
    if (!b) throw new Error("Bloqueio não encontrado");
    if (b.guesty_synced && b.guesty_listing_ids) {
      const { unblockGuestyDates } = await import("./guesty.server");
      await unblockGuestyDates(b.guesty_listing_ids.split(","), b.start_date, b.end_date);
    }
    const { error } = await context.supabase.from("owner_blocks").delete().eq("id", b.id);
    if (error) throw new Error(error.message);
    return { ok: true, staysManual: b.stays_synced };
  });
