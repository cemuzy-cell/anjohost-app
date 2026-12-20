import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/modules/crm/integrations/supabase/types";
import { VIDEO_BUCKET } from "@/modules/crm/lib/anuncio-media";

export const getAnuncioPublico = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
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
    const { data: rows, error } = await sb.rpc("get_anuncio_publico", { _id: data.id });
    if (error) throw new Error(error.message);
    const a = rows?.[0];
    if (!a) return null;
    const { data: precos, error: precoError } = await sb.rpc("list_anuncios_precos_mensais", { _id: data.id });
    if (precoError) throw new Error(precoError.message);
    let fotos: string[] = [];
    if (a.fotos?.length) {
      const { data: signed } = await sb.storage.from("anuncios-fotos").createSignedUrls(a.fotos, 60 * 60 * 24);
      fotos = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];
    }
    const { data: videoRows, error: videoError } = await sb.rpc("get_anuncio_videos", { _id: data.id });
    if (videoError) throw new Error(videoError.message);
    const paths = videoRows?.[0]?.videos ?? [];
    let videos: string[] = [];
    if (paths.length) {
      const { data: signed, error } = await sb.storage.from(VIDEO_BUCKET).createSignedUrls(paths, 60 * 60 * 24);
      if (error) throw new Error(error.message);
      videos = (signed ?? []).flatMap((s) => s.signedUrl ? [s.signedUrl] : []);
    }
    return { ...a, fotos, videos, modalidade: precos?.[0]?.modalidade ?? "venda", valores_mensais: precos?.[0]?.valores_mensais ?? [] };
  });
