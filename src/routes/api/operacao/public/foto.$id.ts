import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const idSchema = z.string().uuid();

/**
 * Opens one demand photo for people outside the app (e.g. a technician on WhatsApp).
 * The photo id is a random UUID, so only someone who received the link can open it.
 */
export const Route = createFileRoute("/api/operacao/public/foto/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const parsed = idSchema.safeParse(params.id);
        if (!parsed.success) return new Response("Foto não encontrada", { status: 404 });
        const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
        const { data: photo } = await supabaseAdmin
          .from("demand_photos")
          .select("path")
          .eq("id", parsed.data)
          .maybeSingle();
        if (!photo) return new Response("Foto não encontrada", { status: 404 });
        const { data: signed, error } = await supabaseAdmin.storage
          .from("demand-photos")
          .createSignedUrl(photo.path, 60 * 10);
        if (error || !signed?.signedUrl) {
          console.error("photo link", error?.message);
          return new Response("Foto indisponível", { status: 502 });
        }
        return new Response(null, {
          status: 302,
          headers: { Location: signed.signedUrl, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
