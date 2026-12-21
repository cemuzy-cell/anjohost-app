import { createFileRoute } from "@tanstack/react-router";
import { contatoSiteSchema, origemPermitida } from "@/lib/leads-site";

// Formulário "Fale com a gente" do site anjohost.com.br. Público, sem chave: só aceita as origens do site,
// valida tudo, ignora robôs (campo escondido) e repetições do mesmo contato em 10 minutos.

function cors(origin: string | null): Record<string, string> {
  return origemPermitida(origin)
    ? { "Access-Control-Allow-Origin": origin as string, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", Vary: "Origin" }
    : { Vary: "Origin" };
}
const json = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...h } });

export const Route = createFileRoute("/api/site/contato")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => new Response(null, { status: 204, headers: cors(request.headers.get("origin")) }),
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        const h = cors(origin);
        if (!origemPermitida(origin)) return json({ ok: false, error: "origem não permitida" }, 403, h);
        const texto = await request.text();
        if (texto.length > 4000) return json({ ok: false, error: "muito grande" }, 413, h);
        let bruto: unknown;
        try {
          bruto = JSON.parse(texto);
        } catch {
          return json({ ok: false, error: "json inválido" }, 400, h);
        }
        const p = contatoSiteSchema.safeParse(bruto);
        if (!p.success) return json({ ok: false, error: "dados inválidos", campos: p.error.issues.map((i) => i.path.join(".")) }, 400, h);
        const d = p.data;
        if (d.empresa_site) return json({ ok: true }, 200, h); // robô: finge que deu certo

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const admin = supabaseAdmin as any;
        const desde = new Date(Date.now() - 10 * 60 * 1000).toISOString();
        const { data: repetido } = await admin.from("ah_leads_site").select("id").eq("contato", d.contato).gte("created_at", desde).limit(1);
        if (repetido?.length) return json({ ok: true }, 200, h);

        const { error } = await admin.from("ah_leads_site").insert({
          nome: d.nome, pais: d.pais, canal: d.canal, contato: d.contato, imoveis: d.imoveis,
          idioma: d.idioma, pagina: d.pagina ?? null, origem: d.origem ?? null,
        });
        if (error) {
          console.error("contato site:", error.message);
          return json({ ok: false, error: "não foi possível registrar" }, 500, h);
        }
        return json({ ok: true }, 200, h);
      },
    },
  },
});
