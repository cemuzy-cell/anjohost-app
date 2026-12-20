import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";
import { compare, matchListings, splitIds, type CheckRow, type HubRes } from "./guesty-check";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function assertAdmin(context: { supabase: Any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Acesso restrito ao master");
}

type Prop = { id: string; name: string; guesty_listing_id: string | null; retain_cleaning_fee: boolean; admin_fee_pct: number };

export const guestyListings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { fetchGuestyListings } = await import("./guesty.server");
    const listings = await fetchGuestyListings();
    const { data: props } = await context.supabase.from("properties").select("id, name, guesty_listing_id").order("name");
    const suggested = matchListings((props ?? []).filter((p) => !p.guesty_listing_id), listings);
    return { listings, suggestions: Object.fromEntries([...suggested].map(([k, v]) => [k, v.join(",")])) as Record<string, string> };
  });

export const saveGuestyLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ links: z.array(z.object({ property_id: z.string().uuid(), guesty_listing_id: z.string().max(1000).nullable() })).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    for (const l of data.links) {
      const { error } = await context.supabase.from("properties").update({ guesty_listing_id: l.guesty_listing_id }).eq("id", l.property_id);
      if (error) throw new Error(error.message);
    }
    return { saved: data.links.length };
  });

export const guestyDoubleCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { fetchGuestyListings, fetchGuestyReservations } = await import("./guesty.server");
    const [listings, guesty, propsRes] = await Promise.all([
      fetchGuestyListings(),
      fetchGuestyReservations(data.from, data.to),
      context.supabase.from("properties").select("id, name, guesty_listing_id, retain_cleaning_fee, admin_fee_pct").order("name"),
    ]);
    const props = (propsRes.data ?? []) as Prop[];
    const auto = matchListings(props.filter((p) => !p.guesty_listing_id), listings);
    const listingToProp = new Map<string, Prop>();
    for (const p of props) {
      const lids = p.guesty_listing_id ? splitIds(p.guesty_listing_id) : (auto.get(p.id) ?? []);
      for (const lid of lids) listingToProp.set(lid, p);
    }
    const hub: HubRes[] = [];
    for (let i = 0; i < 50; i++) {
      const { data: page, error } = await context.supabase.from("reservations")
        .select("id, property_id, guest_name, check_in, check_out, total_value, override_value, override_note, base_value, channel_fee, cleaning_fee, channel, status, stays_id, guesty_id")
        .lte("check_in", data.to).gte("check_out", data.from).order("id").range(i * 1000, i * 1000 + 999);
      if (error) throw new Error(error.message);
      hub.push(...((page ?? []) as HubRes[]));
      if (!page || page.length < 1000) break;
    }
    const today = new Date().toISOString().slice(0, 10);
    const rows: CheckRow[] = [];
    const unlinked = new Map<string, { id: string; name: string; count: number }>();
    for (const p of new Set(listingToProp.values())) {
      const lids = [...listingToProp.entries()].filter(([, v]) => v.id === p.id).map(([k]) => k);
      const g = guesty.filter((r) => lids.includes(r.listingId));
      const h = hub.filter((r) => r.property_id === p.id);
      rows.push(...compare(p.id, { retain_cleaning_fee: p.retain_cleaning_fee, admin_fee_pct: Number(p.admin_fee_pct) }, g, h, today));
    }
    for (const r of guesty) {
      if (listingToProp.has(r.listingId)) continue;
      const u = unlinked.get(r.listingId) ?? { id: r.listingId, name: r.listingName ?? listings.find((l) => l.id === r.listingId)?.name ?? r.listingId, count: 0 };
      u.count++; unlinked.set(r.listingId, u);
    }
    return {
      rows,
      props: props.map((p) => ({ id: p.id, name: p.name, linked: !!(p.guesty_listing_id ?? auto.get(p.id)), auto: !p.guesty_listing_id && auto.has(p.id), retain_cleaning_fee: p.retain_cleaning_fee, admin_fee_pct: Number(p.admin_fee_pct) })),
      unlinked: [...unlinked.values()].sort((a, b) => b.count - a.count),
      guestyTotal: guesty.length,
      today,
    };
  });

const item = z.object({
  action: z.enum(["import", "fix_value", "fix_dates", "cancel"]),
  property_id: z.string().uuid(),
  hub_id: z.string().uuid().nullable(),
  guesty_id: z.string().max(64),
  code: z.string().max(64).nullable(),
  guest: z.string().max(200).nullable(),
  channel: z.string().max(60),
  check_in: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  check_out: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total: z.number().min(0),
  cleaning: z.number().min(0),
  channel_fee: z.number().min(0),
  base: z.number().min(0),
});

export const guestyApply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ items: z.array(item).min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    let done = 0;
    const errors: string[] = [];
    for (const it of data.items) {
      const ref = `Conferência Guesty · reserva ${it.code ?? it.guesty_id}`;
      let error: { message: string } | null = null;
      if (it.action === "import") {
        ({ error } = await sb.from("reservations").insert({
          property_id: it.property_id, guesty_id: it.guesty_id, guest_name: it.guest, check_in: it.check_in, check_out: it.check_out,
          total_value: it.total, cleaning_fee: it.cleaning, channel_fee: it.channel_fee, base_value: it.base,
          channel: `${it.channel} (Guesty)`, status: "booked", override_note: ref, synced_at: new Date().toISOString(),
        }));
      } else if (!it.hub_id) {
        error = { message: "reserva do hub não informada" };
      } else if (it.action === "fix_value") {
        ({ error } = await sb.from("reservations").update({ override_value: it.base, override_note: ref, guesty_id: it.guesty_id }).eq("id", it.hub_id));
      } else if (it.action === "fix_dates") {
        const { data: cur } = await sb.from("reservations").select("stays_id").eq("id", it.hub_id).maybeSingle();
        if (cur?.stays_id) error = { message: "reserva da Stays — corrija as datas na Stays" };
        else ({ error } = await sb.from("reservations").update({ check_in: it.check_in, check_out: it.check_out, override_value: it.base, override_note: ref, guesty_id: it.guesty_id }).eq("id", it.hub_id));
      } else {
        ({ error } = await sb.from("reservations").update({ status: "canceled", override_note: `${ref} (cancelada na Guesty)` }).eq("id", it.hub_id));
      }
      if (error) errors.push(`${it.guest ?? it.code ?? it.guesty_id}: ${error.message}`);
      else done++;
    }
    return { done, errors: errors.slice(0, 20) };
  });

/** Full Guesty sync now (last 90 days and future), the same as the automatic one but without waiting for the next run. */
export const guestySyncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { runGuestySync } = await import("./guesty-sync.server");
    return await runGuestySync({ full: true });
  });

export const guestySyncStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase.from("sync_state").select("last_run_at, last_ok, info").eq("name", "guesty").maybeSingle();
    return (data ?? null) as { last_run_at: string | null; last_ok: boolean | null; info: Any } | null;
  });
