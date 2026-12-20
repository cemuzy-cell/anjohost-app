import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Filtros = z.object({
  acomodacao_id: z.string().uuid().optional(),
  categoria: z.enum(["vistoria", "implantacao"]).optional(),
  finalizada: z.enum(["true", "false"]).optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limite: z.coerce.number().int().min(1).max(1000).optional(),
});

export const Route = createFileRoute("/api/inventario/public/v1/vistorias")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const api = await import("@/modules/inventario/lib/api-publica.server");
        const negado = api.verificarChave(request);
        if (negado) return negado;

        const f = Filtros.safeParse(Object.fromEntries(new URL(request.url).searchParams));
        if (!f.success) return api.json({ erro: "Parâmetros inválidos" }, 400);

        let q = api.supabaseAdmin
          .from("vistorias")
          .select("*, acomodacao:acomodacoes(id, apelido, nome, bairro)")
          .order("data", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(f.data.limite ?? 200);
        if (f.data.acomodacao_id) q = q.eq("acomodacao_id", f.data.acomodacao_id);
        if (f.data.categoria) q = q.eq("categoria", f.data.categoria);
        if (f.data.finalizada) q = q.eq("finalizada", f.data.finalizada === "true");
        if (f.data.desde) q = q.gte("data", f.data.desde);
        if (f.data.ate) q = q.lte("data", f.data.ate);

        const { data, error } = await q;
        if (error) {
          console.error("api vistorias", error);
          return api.json({ erro: "Falha ao ler vistorias" }, 500);
        }
        return api.json({ total: data.length, vistorias: data });
      },
    },
  },
});
