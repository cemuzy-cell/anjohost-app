import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/inventario/integrations/supabase/auth-middleware";

export const buscarFotosAirbnb = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ url: z.string().url().refine((u) => /airbnb\./.test(u)) }).parse(d))
  .handler(async ({ data }) => {
    const r = await fetch(data.url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
        "Accept-Language": "pt-BR",
      },
    });
    if (!r.ok) return { fotos: [] as string[], erro: `Airbnb respondeu ${r.status}` };
    const html = await r.text();
    const seen: string[] = [];
    for (const m of html.matchAll(/https:\/\/a0\.muscache\.com\/im\/pictures\/[^"?\\\s]+\.(?:jpe?g|webp)/g)) {
      const p = m[0];
      if (/Hosting|miso|prohost/.test(p) && !seen.includes(p)) seen.push(p);
    }
    return { fotos: seen.slice(0, 8), erro: null as string | null };
  });
