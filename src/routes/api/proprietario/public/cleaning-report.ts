import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Body = z.object({
  external_id: z.string().max(200).optional(),
  canal_listing_id: z.string().max(200).optional(),
  property_id: z.string().uuid().optional(),
  cleaner_name: z.string().max(200).optional(),
  finished_at: z.string().optional(),
  notes: z.string().max(5000).optional(),
  checklist: z.array(z.object({ item: z.string().max(300), ok: z.boolean(), note: z.string().max(1000).optional() })).max(200).default([]),
  media: z.array(z.object({ url: z.string().url().max(2000), type: z.enum(["photo", "video"]) })).max(200).default([]),
});

export const Route = createFileRoute("/api/proprietario/public/cleaning-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("x-sync-token");
        if (!token) return new Response("Unauthorized", { status: 401 });
        const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = supabaseAdmin as any;
        const { data: t } = await db.from("sync_tokens").select("token").eq("name", "anjohost").maybeSingle();
        if (!t?.token || t.token !== token) return new Response("Unauthorized", { status: 401 });

        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: parsed.error.flatten() }, { status: 400 });
        const b = parsed.data;

        let pid = b.property_id;
        if (!pid && b.canal_listing_id) {
          const { data: p } = await db.from("properties").select("id").eq("canal_listing_id", b.canal_listing_id).maybeSingle();
          pid = p?.id;
        }
        if (!pid) return Response.json({ error: "Apartamento não encontrado" }, { status: 404 });

        const row = {
          property_id: pid, external_id: b.external_id ?? null, cleaner_name: b.cleaner_name ?? null,
          finished_at: b.finished_at ?? new Date().toISOString(), notes: b.notes ?? null, checklist: b.checklist, media: b.media,
        };
        const { error } = b.external_id
          ? await db.from("cleaning_reports").upsert(row, { onConflict: "external_id" })
          : await db.from("cleaning_reports").insert(row);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ ok: true });
      },
    },
  },
});
