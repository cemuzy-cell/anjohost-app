import { createFileRoute } from "@tanstack/react-router";

async function handle(request: Request) {
  const { atenderLeadsApi } = await import("@/modules/crm/lib/crm-api.server");
  const { ORIGEM_TALKGUEST } = await import("@/modules/crm/lib/crm-api");
  // The key check inside atenderLeadsApi runs before any database access.
  return atenderLeadsApi(request, process.env["TALKGUEST_API_KEY"], {
    buscar: async (telefone) => {
      const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin.rpc("crm_leads_por_telefone", { _telefone: telefone });
      if (error) throw new Error("Falha ao consultar leads");
      return data ?? [];
    },
    registrar: async (lead) => {
      const { supabaseAdmin } = await import("@/modules/crm/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin.rpc("crm_registrar_lead_externo", {
        _nome: lead.nome,
        _telefone: lead.telefone,
        _email: lead.email as string,
        _bairro: lead.bairro as string,
        _tipo: lead.tipo,
        _observacoes: lead.observacoes as string,
        _atendente: lead.atendente as string,
        _origem: ORIGEM_TALKGUEST,
      });
      const row = data?.[0];
      if (error || !row) throw new Error("Falha ao registrar lead");
      return row;
    },
  });
}

export const Route = createFileRoute("/api/crm/public/v1/leads")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
