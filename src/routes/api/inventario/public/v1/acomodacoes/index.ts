import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const Filtros = z.object({
  bairro: z.string().max(100).optional(),
  busca: z.string().max(100).optional(),
  incluir_distrato: z.enum(["true", "false"]).optional(),
  sem_fotos: z.enum(["true", "false"]).optional(),
});

export const Route = createFileRoute("/api/inventario/public/v1/acomodacoes/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const api = await import("@/modules/inventario/lib/api-publica.server");
        const negado = api.verificarChave(request);
        if (negado) return negado;

        const f = Filtros.safeParse(Object.fromEntries(new URL(request.url).searchParams));
        if (!f.success) return api.json({ erro: "Parâmetros inválidos" }, 400);

        let q = api.supabaseAdmin.from("acomodacoes").select("*").order("ordem").order("apelido");
        if (f.data.incluir_distrato !== "true") q = q.eq("em_distrato", false);
        if (f.data.bairro) q = q.ilike("bairro", f.data.bairro);
        if (f.data.busca) {
          const b = f.data.busca.replace(/[%,()]/g, " ");
          q = q.or(`apelido.ilike.%${b}%,nome.ilike.%${b}%,predio.ilike.%${b}%,endereco.ilike.%${b}%`);
        }
        const { data, error } = await q;
        if (error) {
          console.error("api acomodacoes", error);
          return api.json({ erro: "Falha ao ler acomodações" }, 500);
        }
        if (f.data.sem_fotos === "true")
          return api.json({ total: data.length, acomodacoes: data.map(({ fotos: _f, fotos_comodos: _c, ...r }) => r) });
        const acomodacoes = await api.comFotos(data);
        return api.json({ total: acomodacoes.length, acomodacoes });
      },
    },
  },
});
