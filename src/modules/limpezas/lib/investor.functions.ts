import { APP_URL } from "@/lib/app-url";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";

const ENDPOINT = `${APP_URL}/api/proprietario/public/cleaning-report`;
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Sends a finished Check-out cleaning to the Painel Investidor. */
export const sendInvestorReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cleaningId: string }) => ({ cleaningId: String(d.cleaningId) }))
  .handler(async ({ data, context }) => {
    const token = process.env["INVESTOR_PANEL_TOKEN"];
    if (!token) return { ok: false, error: "Chave do Painel Investidor não configurada" };
    const { supabase } = context;

    const { data: c, error } = await supabase
      .from("cleanings")
      .select("id, cleaning_type, status, completed_at, notes, checklist, cleaner_id, apartment_id, apartments(canal_listing_id, pms_listing_id)")
      .eq("id", data.cleaningId)
      .single();
    if (error || !c) return { ok: false, error: "Limpeza não encontrada" };
    if (c.status !== "concluida" || !/check-?out/i.test(c.cleaning_type)) return { ok: false, skipped: true };
    const apt = c.apartments as { canal_listing_id: string | null; pms_listing_id: string | null } | null;
    const listing = apt?.canal_listing_id ?? undefined;
    const pmsListing = apt?.pms_listing_id ?? undefined;
    if (!listing && !pmsListing) return { ok: false, error: "Apartamento sem ID do anúncio" };

    const [{ data: media }, { data: obs }, { data: prof }] = await Promise.all([
      supabase.from("cleaning_media").select("path, media_type").eq("cleaning_id", c.id).order("created_at"),
      supabase.from("observations").select("body").eq("cleaning_id", c.id).order("created_at"),
      c.cleaner_id
        ? supabase.from("profiles").select("full_name").eq("id", c.cleaner_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const links = await Promise.all(
      (media ?? []).map(async (m) => {
        if (/^https?:\/\//.test(m.path)) return { url: m.path, type: m.media_type === "video" ? "video" : "photo" };
        const { data: s } = await supabase.storage.from("media").createSignedUrl(m.path, ONE_YEAR);
        return s?.signedUrl ? { url: s.signedUrl, type: m.media_type === "video" ? "video" : "photo" } : null;
      }),
    );

    const notes = [c.notes, ...(obs ?? []).map((o) => o.body)].filter(Boolean).join("\n\n");
    const body = {
      external_id: c.id,
      canal_listing_id: listing,
      pms_listing_id: pmsListing,
      cleaner_name: (prof as { full_name: string | null } | null)?.full_name ?? undefined,
      finished_at: c.completed_at ?? new Date().toISOString(),
      notes: notes ? notes.slice(0, 5000) : undefined,
      checklist: ((c.checklist as { label: string; done: boolean }[]) ?? []).map((x) => ({ item: x.label, ok: !!x.done })),
      media: links.filter(Boolean),
    };

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", "x-sync-token": token },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        console.error("Investor panel error", res.status, await res.text());
        return { ok: false, error: `Painel Investidor respondeu ${res.status}` };
      }
      return { ok: true };
    } catch (e) {
      console.error("Investor panel fetch failed", e);
      return { ok: false, error: "Painel Investidor indisponível" };
    }
  });
