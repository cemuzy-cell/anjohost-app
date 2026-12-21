import { createFileRoute } from "@tanstack/react-router";

// Webhook oficial da Meta (WhatsApp Cloud API).
// GET: verificacao do endereco (hub.challenge). POST: mensagens recebidas e ecos do app WhatsApp Business.

export const Route = createFileRoute("/api/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { configWhatsapp } = await import("@/modules/crm/lib/whatsapp.server");
        const u = new URL(request.url);
        const ok = u.searchParams.get("hub.mode") === "subscribe" && !!configWhatsapp().verificacao && u.searchParams.get("hub.verify_token") === configWhatsapp().verificacao;
        return ok ? new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
      },
      POST: async ({ request }) => {
        const { assinaturaValida, configWhatsapp, processarWebhook } = await import("@/modules/crm/lib/whatsapp.server");
        const corpo = await request.text();
        if (!(await assinaturaValida(corpo, request.headers.get("x-hub-signature-256"), configWhatsapp().segredo))) return new Response("assinatura invalida", { status: 401 });
        try {
          await processarWebhook(JSON.parse(corpo));
        } catch (e) {
          console.error("whatsapp webhook:", e);
        }
        return new Response("ok", { status: 200 });
      },
    },
  },
});
