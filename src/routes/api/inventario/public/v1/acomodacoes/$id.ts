import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

export const Route = createFileRoute("/api/inventario/public/v1/acomodacoes/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const api = await import("@/modules/inventario/lib/api-publica.server");
        const negado = api.verificarChave(request);
        if (negado) return negado;

        const id = z.string().uuid().safeParse(params.id);
        if (!id.success) return api.json({ erro: "ID inválido" }, 400);

        const { data, error } = await api.supabaseAdmin.from("acomodacoes").select("*").eq("id", id.data).maybeSingle();
        if (error) {
          console.error("api acomodacao", error);
          return api.json({ erro: "Falha ao ler acomodação" }, 500);
        }
        if (!data) return api.json({ erro: "Acomodação não encontrada" }, 404);

        const { data: vistorias } = await api.supabaseAdmin
          .from("vistorias")
          .select("*")
          .eq("acomodacao_id", id.data)
          .order("data", { ascending: false })
          .limit(20);
        const [acomodacao] = await api.comFotos([data]);
        return api.json({ acomodacao, vistorias: vistorias ?? [] });
      },
    },
  },
});
