import { createFileRoute } from "@tanstack/react-router";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const Route = createFileRoute("/api/proprietario/public/v1/occupancy")({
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
        const now = new Date();
        const from = url.searchParams.get("from") ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
        const to = url.searchParams.get("to") ?? new Date(now.getTime() + 90 * 86400000).toISOString().slice(0, 10);
        const propertyId = url.searchParams.get("property_id");
        if (!DATE.test(from) || !DATE.test(to)) return api.json({ error: "from/to must be YYYY-MM-DD" }, 400);
        if (propertyId && !UUID.test(propertyId)) return api.json({ error: "invalid property_id" }, 400);
        try {
          return api.json({ from, to, data: await api.occupancy(from, to, propertyId) });
        } catch (e) {
          console.error("api occupancy failed", e);
          return api.json({ error: "Internal error" }, 500);
        }
      },
    },
  },
});
