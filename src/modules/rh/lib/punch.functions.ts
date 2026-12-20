import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/rh/integrations/supabase/auth-middleware";

const schema = z.object({
  entryType: z.enum(["entrada", "saida_intervalo", "volta_intervalo", "saida"]),
  latitude: z.number(),
  longitude: z.number(),
  locationId: z.string().uuid().optional(),
  photo: z.string().startsWith("data:image/jpeg;base64,").max(2_000_000),
});

function haversine(a: number, b: number, c: number, d: number) {
  const R = 6371000;
  const toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(c - a);
  const dLon = toR(d - b);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a)) * Math.cos(toR(c)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function compareFaces(refDataUrl: string, liveDataUrl: string) {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { match: null as boolean | null, confidence: null as number | null, error: "IA não configurada" };
  const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      reasoning: { effort: "low" },
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                'Você verifica identidade para registro de ponto. A imagem 1 é a foto cadastrada do funcionário; a imagem 2 foi tirada agora. Diga se é a MESMA pessoa real (rejeite foto de foto/tela se evidente, ou ausência de rosto). Responda somente JSON: {"match": true|false, "confidence": 0-1, "reason": "curto"}',
            },
            { type: "input_image", image_url: refDataUrl },
            { type: "input_image", image_url: liveDataUrl },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    console.error("face compare failed", res.status, await res.text());
    return { match: null, confidence: null, error: res.status === 402 ? "Créditos de IA esgotados" : "Falha na verificação facial" };
  }
  const json = (await res.json()) as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> };
  const text =
    json.output_text ??
    (json.output ?? []).flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join("");
  const m = text.match(/\{[\s\S]*\}/);
  try {
    const parsed = JSON.parse(m?.[0] ?? "{}") as { match?: boolean; confidence?: number; reason?: string };
    return { match: !!parsed.match, confidence: Number(parsed.confidence ?? 0), error: null, reason: parsed.reason };
  } catch {
    return { match: null, confidence: null, error: "Resposta inválida da verificação" };
  }
}

export const registerPunch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase.from("profiles").select("face_photo_path").eq("id", userId).maybeSingle();
    if (!profile?.face_photo_path) throw new Error("Faça o cadastro facial antes de bater o ponto.");

    // location check
    let lq = supabase.from("work_locations").select("*");
    if (data.locationId) lq = lq.eq("id", data.locationId);
    const { data: locs } = await lq;
    let nearest: { id: string; name: string; dist: number; radius: number } | null = null;
    for (const l of locs ?? []) {
      const dist = haversine(data.latitude, data.longitude, l.latitude, l.longitude);
      if (!nearest || dist < nearest.dist) nearest = { id: l.id, name: l.name, dist, radius: l.radius_m };
    }
    const inside = !!nearest && nearest.dist <= nearest.radius;

    // reference photo
    const { data: refBlob, error: refErr } = await supabase.storage.from("faces").download(profile.face_photo_path);
    if (refErr || !refBlob) throw new Error("Não foi possível ler a foto cadastrada.");
    const refB64 = Buffer.from(await refBlob.arrayBuffer()).toString("base64");
    const refUrl = `data:${refBlob.type || "image/jpeg"};base64,${refB64}`;

    const face = await compareFaces(refUrl, data.photo);

    // store live photo
    const path = `${userId}/pontos/${Date.now()}.jpg`;
    const bytes = Buffer.from(data.photo.split(",")[1] ?? "", "base64");
    await supabase.storage.from("faces").upload(path, bytes, { contentType: "image/jpeg" });

    const approved = inside && face.match === true && (face.confidence ?? 0) >= 0.7;
    const notes: string[] = [];
    if (!nearest) notes.push("Nenhum local de trabalho cadastrado");
    else if (!inside) notes.push(`Fora do local (${Math.round(nearest.dist)} m de ${nearest.name})`);
    if (face.error) notes.push(face.error);
    else if (!face.match) notes.push("Rosto não confere");

    const { supabaseAdmin } = await import("@/modules/rh/integrations/supabase/client.server");
    const { data: entry, error } = await supabaseAdmin
      .from("time_entries")
      .insert({
        user_id: userId,
        entry_type: data.entryType,
        latitude: data.latitude,
        longitude: data.longitude,
        location_id: nearest?.id ?? null,
        distance_m: nearest ? Math.round(nearest.dist) : null,
        photo_path: path,
        face_match: face.match,
        face_confidence: face.confidence,
        status: approved ? "aprovado" : "pendente",
        note: notes.join(" · ") || null,
      })
      .select("id, status, note, created_at")
      .single();
    if (error) throw new Error("Erro ao salvar o ponto.");
    return { ...entry, locationName: nearest?.name ?? null };
  });
