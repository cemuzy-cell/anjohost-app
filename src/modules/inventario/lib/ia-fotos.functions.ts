import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/inventario/integrations/supabase/auth-middleware";
import { COMODO_KEYS, type Comodo } from "@/modules/inventario/lib/comodos";

const LOTE = 10;

async function classificarLote(apiKey: string, urls: string[]): Promise<Comodo[]> {
  const content: Record<string, unknown>[] = [
    {
      type: "input_text",
      text: `Você recebe ${urls.length} fotos de um apartamento de aluguel por temporada, na ordem. Para cada foto (índice começando em 0) diga qual cômodo ela mostra. Use: fachada (prédio por fora, portaria, entrada), sala, quarto, cozinha, banheiro, varanda, area_servico (lavanderia), area_comum (piscina, academia, áreas do condomínio), vista (paisagem vista da janela), outros.`,
    },
    ...urls.map((u) => ({ type: "input_image", image_url: u })),
  ];
  const r = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      input: [{ role: "user", content }],
      stream: true,
      store: false,
      reasoning: { effort: "low", summary: "auto" },
      include: ["reasoning.encrypted_content"],
      text: {
        format: {
          type: "json_schema",
          name: "comodos",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["fotos"],
            properties: {
              fotos: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["indice", "comodo"],
                  properties: { indice: { type: "integer" }, comodo: { type: "string", enum: COMODO_KEYS } },
                },
              },
            },
          },
        },
      },
    }),
  });
  if (!r.ok || !r.body) {
    const t = await r.text().catch(() => "");
    console.error("IA fotos", r.status, t);
    if (r.status === 402) throw new Error("Créditos de IA esgotados");
    if (r.status === 429) throw new Error("Muitas solicitações, tente em instantes");
    throw new Error("Falha na IA");
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let texto = "";
  let recusa = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const p = line.slice(5).trim();
      if (!p || p === "[DONE]") continue;
      try {
        const ev = JSON.parse(p);
        if (ev.type === "response.output_text.delta") texto += ev.delta;
        else if (ev.type === "response.refusal.delta") recusa = true;
        else if (ev.type === "error" || ev.type === "response.failed") throw new Error("Falha na IA");
      } catch (e) {
        if ((e as Error).message === "Falha na IA") throw e;
      }
    }
  }
  if (recusa || !texto) throw new Error("A IA não retornou resultado");
  const out = JSON.parse(texto) as { fotos: { indice: number; comodo: Comodo }[] };
  return urls.map((_, idx) => out.fotos.find((f) => f.indice === idx)?.comodo ?? "outros");
}

export const classificarFotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ refs: z.array(z.string().min(1).max(1000)).min(1).max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: master } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!master) throw new Error("Apenas o master pode usar a organização por IA");
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) throw new Error("IA não configurada");

    const urls: string[] = [];
    for (const ref of data.refs) {
      if (/^https?:\/\//.test(ref)) urls.push(ref);
      else {
        const { data: s } = await context.supabase.storage.from("fotos").createSignedUrl(ref, 600);
        if (!s?.signedUrl) throw new Error("Foto não encontrada");
        urls.push(s.signedUrl);
      }
    }
    const resultado: Record<string, Comodo> = {};
    for (let i = 0; i < urls.length; i += LOTE) {
      const comodos = await classificarLote(apiKey, urls.slice(i, i + LOTE));
      comodos.forEach((c, j) => (resultado[data.refs[i + j]!] = c));
    }
    return resultado;
  });
