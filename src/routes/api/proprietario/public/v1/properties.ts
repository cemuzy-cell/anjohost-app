import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/proprietario/public/v1/properties")({
  server: {
    handlers: {
      OPTIONS: async () => {
        const { corsHeaders } = await import("@/modules/proprietario/lib/public-api.server");
        return new Response(null, { status: 204, headers: corsHeaders });
      },
      GET: async ({ request }) => {
        const api = await import("@/modules/proprietario/lib/public-api.server");
        const denied = await api.checkApiKey(request);
        if (denied) return denied;
        try {
          return api.json({ data: await api.listProperties() });
        } catch (e) {
          console.error("api properties failed", e);
          return api.json({ error: "Internal error" }, 500);
        }
      },
    },
  },
});
