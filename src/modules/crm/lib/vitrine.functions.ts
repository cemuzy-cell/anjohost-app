import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/modules/crm/integrations/supabase/types";

export const listarVitrine = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
  const { data, error } = await sb.rpc("list_anuncios_publicos");
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const { data: precos, error: precoError } = await sb.rpc("list_anuncios_precos_mensais");
  if (precoError) throw new Error(precoError.message);
  const paths = rows.map((r) => r.capa).filter(Boolean) as string[];
  let urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await sb.storage.from("anuncios-fotos").createSignedUrls(paths, 60 * 60 * 24);
    urls = Object.fromEntries((signed ?? []).filter((s) => s.path && s.signedUrl).map((s) => [s.path as string, s.signedUrl as string]));
  }
  return rows.map((r) => ({ ...r, valores_mensais: precos?.find((p) => p.id === r.id)?.valores_mensais ?? [], capa: r.capa ? urls[r.capa] ?? null : null }));
});
