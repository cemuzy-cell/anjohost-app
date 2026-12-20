// Server-only: sends owner blocks/own bookings to Pms (calendar owner block) and Canal, recording the outcome on owner_blocks.

export type BlockData = { kind: string; start_date: string; end_date: string; guests_count: number | null; guest_full_name: string | null; guest_phone: string | null; note: string | null };
export type BlockRow = BlockData & { id: string; created_by: string | null; canal_synced: boolean; pms_synced: boolean };
export type BlockProp = { canal_listing_id: string | null; pms_listing_id: string | null };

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

async function pushToCanal(listingId: string, b: BlockData, owner?: string | null) {
  const domain = process.env["CANAL_DOMAIN"];
  const id = process.env["CANAL_CLIENT_ID"];
  const secret = process.env["CANAL_CLIENT_SECRET"];
  if (!domain || !id || !secret) throw new Error("Credenciais do canal não configuradas");
  const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const res = await fetch(`https://${host}/external/v1/booking/reservations`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${id}:${secret}`), "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ type: "blocked", listingId, checkInDate: b.start_date, checkOutDate: b.end_date, internalNote: blockNote(b, owner), cleaningTaskAfter: true }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`canal [${res.status}]: ${text.slice(0, 300)}`);
  const json = JSON.parse(text || "{}");
  return String(json._id ?? json.id ?? "");
}

/** Sends a block to whichever systems still miss it (Pms and Canal independently) and records the outcome. */
export async function pushBlock(row: BlockRow, prop: BlockProp) {
  const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
  let owner: string | null = null;
  if (row.created_by) {
    const { data: p } = await supabaseAdmin.from("profiles").select("full_name, email").eq("id", row.created_by).maybeSingle();
    owner = p ? [p.full_name, p.email].filter(Boolean).join(" · ") : null;
  }
  const errors: string[] = [];
  let pms = row.pms_synced, canal = row.canal_synced;

  if (!pms) {
    const ids = (prop.pms_listing_id ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!ids.length) {
      await supabaseAdmin.from("owner_blocks").update({ pms_error: "Imóvel sem anúncio da Pms" }).eq("id", row.id);
    } else {
      try {
        const { blockPmsDates } = await import("./pms.server");
        const done = await blockPmsDates(ids, row.start_date, row.end_date, blockNote(row, owner));
        await supabaseAdmin.from("owner_blocks").update({ pms_synced: true, pms_listing_ids: done.join(","), pms_error: null, pms_synced_at: new Date().toISOString() }).eq("id", row.id);
        pms = true;
      } catch (e) {
        const msg = (e as Error).message;
        console.error("PMS block failed", msg);
        errors.push(msg);
        await supabaseAdmin.from("owner_blocks").update({ pms_error: msg }).eq("id", row.id);
      }
    }
  }
  if (!canal && prop.canal_listing_id) {
    try {
      const sid = await pushToCanal(prop.canal_listing_id, row, owner);
      await supabaseAdmin.from("owner_blocks").update({ canal_synced: true, canal_block_id: sid, canal_error: null }).eq("id", row.id);
      canal = true;
    } catch (e) {
      const msg = (e as Error).message;
      console.error("canal block failed", msg);
      await supabaseAdmin.from("owner_blocks").update({ canal_error: msg }).eq("id", row.id);
    }
  }
  return { pms, canal, errors };
}
