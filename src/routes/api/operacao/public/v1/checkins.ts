import { createFileRoute } from "@tanstack/react-router";

/** External apps register or update check-ins here (one, a list, or { itens: [...] }). Requires the OPERACAO_API_KEY. */
export const Route = createFileRoute("/api/operacao/public/v1/checkins")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const api = await import("@/modules/operacao/lib/public-api.server");
        const authFailure = await api.authenticateApiRequest(request);
        if (authFailure) return authFailure;
        const items = await api.readJsonItems(request);
        if (items instanceof Response) return items;
        return api.resultsResponse(await api.upsertCheckins(items));
      },
    },
  },
});
