// Z-API connection status and webhook setup for the Equipe page (Supervisão / Master only).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireWriteAccess } from "@/modules/atendimento/lib/write-access";

const LineInput = z.object({ line: z.enum(["whatsapp_proprietario", "whatsapp_hospede"]) });

async function assertSupervisor(ctx: { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Só a Supervisão e o Master podem ver a conexão do WhatsApp.");
}

export const getZapiStatus = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((d: unknown) => LineInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSupervisor(context);
    const { zapiConnectionStatus } = await import("@/modules/atendimento/lib/zapi.server");
    return zapiConnectionStatus(data.line);
  });

export const activateZapiWebhooks = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((d: unknown) => LineInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSupervisor(context);
    const { zapiPointWebhooks } = await import("@/modules/atendimento/lib/zapi.server");
    return zapiPointWebhooks(data.line);
  });

export const getZapiQr = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((d: unknown) => LineInput.parse(d))
  .handler(async ({ context, data }) => {
    await assertSupervisor(context);
    const { zapiQrCode } = await import("@/modules/atendimento/lib/zapi.server");
    return zapiQrCode(data.line);
  });
