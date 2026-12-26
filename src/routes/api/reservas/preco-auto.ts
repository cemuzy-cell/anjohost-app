import { createFileRoute } from "@tanstack/react-router";

// Chamado todo dia pelo agendador do banco (pg_cron) com o token guardado em sys_tokens.
export const Route = createFileRoute("/api/reservas/preco-auto")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("x-sync-token");
        if (!token) return new Response("Unauthorized", { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data } = await (supabaseAdmin as any).from("sys_tokens").select("token").eq("nome", "preco_auto").maybeSingle();
        if (!data?.token || data.token !== token) return new Response("Unauthorized", { status: 401 });
        try {
          const { precoAutoTodos } = await import("@/modules/reservas/lib/preco-auto.server");
          return Response.json({ ok: true, clientes: await precoAutoTodos() });
        } catch (e) {
          console.error("[preco-auto]", e);
          return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
        }
      },
      GET: () => Response.json({ ok: true, info: "Anjo Host · preço automático" }),
    },
  },
});
