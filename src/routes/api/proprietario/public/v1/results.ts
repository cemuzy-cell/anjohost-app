import { createFileRoute } from "@tanstack/react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/proprietario/public/v1/results")({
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
        const url = new URL(request.url);
        const month = url.searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
        const propertyId = url.searchParams.get("property_id");
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return api.json({ error: "month must be YYYY-MM" }, 400);
        if (propertyId && !UUID.test(propertyId)) return api.json({ error: "invalid property_id" }, 400);
        try {
          return api.json({ month, data: await api.monthResults(month, propertyId) });
        } catch (e) {
          console.error("api results failed", e);
          return api.json({ error: "Internal error" }, 500);
        }
      },
    },
  },
});
