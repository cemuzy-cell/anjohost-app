import { supabaseAdmin } from "@/modules/inventario/integrations/supabase/client.server";
import { comodoLabel } from "@/modules/inventario/lib/comodos";

// Read-only API for other apps. Callers send the shared key in the x-api-key header.
// Meant to be called server-to-server (no CORS), so the key never reaches a browser.

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Returns an error Response when the caller is not allowed, otherwise null. */
export function verificarChave(request: Request): Response | null {
  const esperado = process.env["ANJOHOST_API_KEY"];
  if (!esperado) return json({ erro: "API não configurada" }, 503);
  const recebido = request.headers.get("x-api-key") ?? request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!recebido || !iguais(recebido, esperado)) return json({ erro: "Chave inválida" }, 401);
  return null;
}

type Linha = { fotos: string[] | null; fotos_comodos: unknown } & Record<string, unknown>;

/** Replaces photo refs with usable URLs (signed for 6h when stored in the private bucket). */
export async function comFotos<T extends Linha>(linhas: T[]) {
  const caminhos = [...new Set(linhas.flatMap((l) => (l.fotos ?? []).filter((f) => !/^https?:\/\//.test(f))))];
  const assinadas = new Map<string, string>();
  for (let i = 0; i < caminhos.length; i += 500) {
    const { data } = await supabaseAdmin.storage.from("fotos").createSignedUrls(caminhos.slice(i, i + 500), 6 * 3600);
    data?.forEach((d) => d.path && d.signedUrl && assinadas.set(d.path, d.signedUrl));
  }
  return linhas.map(({ fotos, fotos_comodos, ...resto }) => {
    const mapa = (fotos_comodos ?? {}) as Record<string, string>;
    return {
      ...resto,
      fotos: (fotos ?? [])
        .map((ref) => {
          const url = /^https?:\/\//.test(ref) ? ref : assinadas.get(ref);
          const comodo = mapa[ref] ?? null;
          return url ? { url, comodo, comodo_nome: comodo ? comodoLabel(comodo) : null } : null;
        })
        .filter(Boolean),
    };
  });
}

export { supabaseAdmin };
