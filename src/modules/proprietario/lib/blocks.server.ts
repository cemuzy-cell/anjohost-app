// Server-only: sends owner blocks/own bookings to Guesty (calendar owner block) and Stays, recording the outcome on owner_blocks.

export type BlockData = { kind: string; start_date: string; end_date: string; guests_count: number | null; guest_full_name: string | null; guest_phone: string | null; note: string | null };
export type BlockRow = BlockData & { id: string; created_by: string | null; stays_synced: boolean; guesty_synced: boolean };
export type BlockProp = { stays_listing_id: string | null; guesty_listing_id: string | null };

export function blockNote(b: BlockData, owner?: string | null) {
  return [
    b.kind === "own_use" ? "Uso próprio do proprietário" : "Reserva do proprietário",
    owner && `Proprietário: ${owner}`,
    b.guest_full_name && `Hóspede: ${b.guest_full_name}`,
    b.guests_count && `Hóspedes: ${b.guests_count}`,
    b.guest_phone && `Tel: ${b.guest_phone}`,
    b.note && `Obs: ${b.note}`,
    "(via Painel Investidor)",
  ].filter(Boolean).join(" | ");
}

async function pushToStays(listingId: string, b: BlockData, owner?: string | null) {
  const domain = process.env["STAYS_DOMAIN"];
  const id = process.env["STAYS_CLIENT_ID"];
  const secret = process.env["STAYS_CLIENT_SECRET"];
  if (!domain || !id || !secret) throw new Error("Credenciais da Stays não configuradas");
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const res = await fetch(`https://${host}/external/v1/booking/reservations`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${id}:${secret}`), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ type: "blocked", listingId, checkInDate: b.start_date, checkOutDate: b.end_date, internalNote: blockNote(b, owner), cleaningTaskAfter: true }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Stays [${res.status}]: ${text.slice(0, 300)}`);
  const json = JSON.parse(text || "{}");
  return String(json._id ?? json.id ?? "");
}

/** Sends a block to whichever systems still miss it (Guesty and Stays independently) and records the outcome. */
export async function pushBlock(row: BlockRow, prop: BlockProp) {
  const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
  let owner: string | null = null;
  if (row.created_by) {
    const { data: p } = await supabaseAdmin.from("profiles").select("full_name, email").eq("id", row.created_by).maybeSingle();
    owner = p ? [p.full_name, p.email].filter(Boolean).join(" · ") : null;
  }
  const errors: string[] = [];
  let guesty = row.guesty_synced, stays = row.stays_synced;

  if (!guesty) {
    const ids = (prop.guesty_listing_id ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!ids.length) {
      await supabaseAdmin.from("owner_blocks").update({ guesty_error: "Imóvel sem anúncio da Guesty" }).eq("id", row.id);
    } else {
      try {
        const { blockGuestyDates } = await import("./guesty.server");
        const done = await blockGuestyDates(ids, row.start_date, row.end_date, blockNote(row, owner));
        await supabaseAdmin.from("owner_blocks").update({ guesty_synced: true, guesty_listing_ids: done.join(","), guesty_error: null, guesty_synced_at: new Date().toISOString() }).eq("id", row.id);
        guesty = true;
      } catch (e) {
        const msg = (e as Error).message;
        console.error("Guesty block failed", msg);
        errors.push(msg);
        await supabaseAdmin.from("owner_blocks").update({ guesty_error: msg }).eq("id", row.id);
      }
    }
  }
  if (!stays && prop.stays_listing_id) {
    try {
      const sid = await pushToStays(prop.stays_listing_id, row, owner);
      await supabaseAdmin.from("owner_blocks").update({ stays_synced: true, stays_block_id: sid, stays_error: null }).eq("id", row.id);
      stays = true;
    } catch (e) {
      const msg = (e as Error).message;
      console.error("Stays block failed", msg);
      await supabaseAdmin.from("owner_blocks").update({ stays_error: msg }).eq("id", row.id);
    }
  }
  return { guesty, stays, errors };
}
