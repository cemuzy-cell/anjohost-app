import { supabase } from "@/modules/inventario/integrations/supabase/client";

/** Downloads a photo ref (storage path or external URL) as a Blob; external hosts without CORS go through the signed-in proxy. */
export async function fotoBlob(ref: string): Promise<Blob | null> {
  if (!/^https?:\/\//.test(ref)) {
    const { data } = await supabase.storage.from("fotos").download(ref);
    return data;
  }
  // Stays and Airbnb image hosts send no CORS headers, so go straight to the proxy for them.
  if (!/\.(stays\.net|muscache\.com|bstatic\.com)\//.test(ref)) {
    const r = await fetch(ref, { referrerPolicy: "no-referrer" }).catch(() => null);
    if (r?.ok) return r.blob();
  }
  const { data: s } = await supabase.auth.getSession();
  const p = await fetch(`/api/inventario/foto-externa?url=${encodeURIComponent(ref)}`, {
    headers: { Authorization: `Bearer ${s.session?.access_token ?? ""}` },
  }).catch(() => null);
  return p?.ok ? p.blob() : null;
}

/** 64-bit difference hash: tiny grayscale version of the image, robust to resizing and recompression. */
export async function hashFoto(ref: string): Promise<boolean[] | null> {
  try {
    const blob = await fotoBlob(ref);
    if (!blob) return null;
    // Shrink in two steps (high-quality resize, then 8x8 box average) so big photos don't alias.
    const W = 72, H = 64, B = 8;
    const bmp = await createImageBitmap(blob, { resizeWidth: W, resizeHeight: H, resizeQuality: "high" });
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0, W, H);
    bmp.close();
    const px = ctx.getImageData(0, 0, W, H).data;
    const cel = (cx: number, cy: number) => {
      let s = 0;
      for (let y = cy * B; y < cy * B + B; y++)
        for (let x = cx * B; x < cx * B + B; x++) {
          const i = (y * W + x) * 4;
          s += px[i]! * 0.299 + px[i + 1]! * 0.587 + px[i + 2]! * 0.114;
        }
      return s;
    };
    const h: boolean[] = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h.push(cel(x, y) > cel(x + 1, y));
    return h;
  } catch {
    return null;
  }
}

export const distancia = (a: boolean[], b: boolean[]) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);
/** Two photos count as the same picture at or below this many differing bits (calibrated on Stays vs Guesty copies). */
export const MESMA_FOTO = 10;
