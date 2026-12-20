import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/crm/public/leads-calculadora")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { receberCalculadora } = await import("@/modules/crm/lib/calculadora-webhook.server");
        return receberCalculadora(request, process.env["CALCULADORA_WEBHOOK_SECRET"], async (lead) => {
          // Only reached after signature, timestamp and payload validation.
          const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.from("leads").upsert(lead, {
            onConflict: "calculadora_contato_id", ignoreDuplicates: true,
          });
          if (error) throw new Error("Falha ao registrar contato");
        });
      },
    },
  },
});