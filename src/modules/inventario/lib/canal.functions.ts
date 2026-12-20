import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/inventario/integrations/supabase/auth-middleware";

type Json = Record<string, unknown>;

function cfg() {
  const domain = (process.env["CANAL_DOMAIN"] ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const id = process.env["CANAL_CLIENT_ID"];
  const secret = process.env["CANAL_CLIENT_SECRET"];
  if (!domain || !id || !secret) throw new Error("canal não configurada");
  return { base: `https://${domain}/external/v1`, auth: "Basic " + btoa(`${id}:${secret}`) };
}

async function canalGet(path: string) {
  const { base, auth } = cfg();
  const r = await fetch(base + path, { headers: { Authorization: auth, Accept: "application/json" } });
  if (!r.ok) {
    console.error("canal", r.status, await r.text().catch(() => ""));
    throw new Error(`canal respondeu ${r.status}`);
  }
  return r.json();
}

function titulo(l: Json) {
  const t = l["_mstitle"] as Record<string, string> | undefined;
  return (t && (t["pt_BR"] || Object.values(t)[0])) || "";
}

function coletarUrls(v: unknown, out: string[]) {
  if (!v) return;
  if (Array.isArray(v)) v.forEach((x) => coletarUrls(x, out));
  else if (typeof v === "object") {
    const o = v as Json;
    if (typeof o["url"] === "string" && /^https?:\/\//.test(o["url"])) out.push((o["url"] as string).replace(/^http:\/\//, "https://"));
    else Object.values(o).forEach((x) => typeof x === "object" && coletarUrls(x, out));
  }
}

export const listarCanal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const todos: { id: string; codigo: string; nome: string; titulo: string }[] = [];
      for (let skip = 0; skip < 2000; skip += 20) {
        const page = (await canalGet(`/content/listings?skip=${skip}&limit=20`)) as Json[];
        if (!Array.isArray(page) || !page.length) break;
        for (const l of page)
          todos.push({
            id: String(l["_id"] ?? ""),
            codigo: String(l["id"] ?? ""),
            nome: String(l["internalName"] ?? ""),
            titulo: titulo(l),
          });
        if (page.length < 20) break;
      }
      return { anuncios: todos, erro: null as string | null };
    } catch (e) {
      return { anuncios: [], erro: (e as Error).message };
    }
  });

export const fotosCanal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(100).regex(/^[\w-]+$/) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const l = (await canalGet(`/content/listings/${data.id}`)) as Json;
      const urls: string[] = [];
      coletarUrls(l["_t_mainImageMeta"], urls);
      coletarUrls(l["_t_imagesMeta"], urls);
      return { fotos: [...new Set(urls)], erro: null as string | null };
    } catch (e) {
      return { fotos: [] as string[], erro: (e as Error).message };
    }
  });
