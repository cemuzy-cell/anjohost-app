import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Funcoes da tela de WhatsApp (so equipe master).

async function exigirMaster(context: { supabase: unknown }) {
  const sb = context.supabase as { rpc: (f: string) => Promise<{ data: unknown }> };
  const { data } = await sb.rpc("is_master");
  if (data !== true) throw new Error("Só a equipe Anjo Host acessa o WhatsApp de vendas.");
}

export const statusWa = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await exigirMaster(context);
    const { statusWhatsapp } = await import("./whatsapp.server");
    return { ...statusWhatsapp(), webhook: `${(process.env["APP_URL"] || "").replace(/\/$/, "")}/api/whatsapp/webhook` };
  });

export const responderComoEquipe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversaId: string; texto: string }) => {
    const texto = String(d.texto ?? "").trim().slice(0, 3000);
    if (!texto) throw new Error("Escreva a mensagem.");
    return { conversaId: String(d.conversaId), texto };
  })
  .handler(async ({ data, context }): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      await exigirMaster(context);
      const { enviarDaEquipe } = await import("./whatsapp.server");
      await enviarDaEquipe(data.conversaId, data.texto);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });
