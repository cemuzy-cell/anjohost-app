// Chamada ao modelo de IA (somente no servidor). A chave fica nos segredos do Cloudflare, nunca no navegador.
// Prioridade: ANTHROPIC_API_KEY (Claude). Sem ela, tenta LOVABLE_API_KEY (gateway da Lovable).

export class IaIndisponivel extends Error {}

export function provedorIa(): "anthropic" | "lovable" | null {
  if (process.env["ANTHROPIC_API_KEY"]) return "anthropic";
  if (process.env["LOVABLE_API_KEY"]) return "lovable";
  return null;
}

export type ImagemIa = { media_type: "image/jpeg" | "image/png" | "image/webp"; data: string }; // base64 sem prefixo

/** buscasWeb > 0 deixa o modelo pesquisar na web (so com a chave da Anthropic) antes de responder. */
export async function chamarIa(sistema: string, usuario: string, maxTokens = 1200, imagens: ImagemIa[] = [], buscasWeb = 0): Promise<string> {
  const p = provedorIa();
  if (!p) throw new IaIndisponivel("A IA ainda não está ligada: falta a chave ANTHROPIC_API_KEY nos segredos do Cloudflare.");

  if (p === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env["ANTHROPIC_API_KEY"]!,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env["IA_MODELO"] || "claude-haiku-4-5-20251001",
        max_tokens: maxTokens,
        system: sistema,
        ...(buscasWeb > 0 ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: buscasWeb }] } : {}),
        messages: [
          {
            role: "user",
            content: imagens.length
              ? [
                  ...imagens.map((im) => ({ type: "image", source: { type: "base64", media_type: im.media_type, data: im.data } })),
                  { type: "text", text: usuario },
                ]
              : usuario,
          },
        ],
      }),
    });
    if (r.status === 401) throw new IaIndisponivel("A chave da IA foi recusada. Confira ANTHROPIC_API_KEY no Cloudflare.");
    if (r.status === 429) throw new Error("Muitas respostas em pouco tempo. Aguarde alguns segundos e tente de novo.");
    if (r.status === 400) {
      const t = await r.text();
      if (/credit|billing/i.test(t)) throw new IaIndisponivel("Os créditos da conta de IA acabaram. Adicione créditos no console da Anthropic.");
      throw new Error("A IA recusou o pedido.");
    }
    if (!r.ok) throw new Error(`A IA não respondeu agora (${r.status}). Tente de novo.`);
    const j = (await r.json()) as { content?: { type: string; text?: string }[] };
    return (j.content ?? []).map((c) => (c.type === "text" ? c.text ?? "" : "")).join("");
  }

  if (imagens.length) throw new IaIndisponivel("A análise de fotos precisa da chave ANTHROPIC_API_KEY no Cloudflare.");
  const { generateResponse } = await import("@lovable.dev/ai-gateway");
  const r = await generateResponse({
    model: "openai/gpt-6-astra",
    instructions: sistema,
    input: [{ role: "user", content: usuario }],
    reasoning: { effort: "low" },
  });
  let out = "";
  for (const item of r.output ?? []) if (item.type === "message") for (const c of item.content ?? []) if (c.type === "output_text") out += c.text;
  return out;
}
