import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/modules/operacao/integrations/supabase/client";

export const PHOTO_BUCKET = "demand-photos";
const MAX_SIDE = 1600;

export type DemandPhoto = {
  id: string;
  demand_id: string;
  path: string;
  created_by: string | null;
  created_at: string;
  url: string | null;
};

export const demandPhotosQuery = (demandId: string) =>
  queryOptions({
    queryKey: ["demand-photos", demandId],
    enabled: !!demandId,
    staleTime: 30 * 60_000,
    queryFn: async (): Promise<DemandPhoto[]> => {
      const { data, error } = await supabase
        .from("demand_photos")
        .select("*")
        .eq("demand_id", demandId)
        .order("created_at");
      if (error) throw error;
      const rows = data ?? [];
      if (!rows.length) return [];
      const { data: signed } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrls(
          rows.map((r) => r.path),
          60 * 60,
        );
      const urlOf = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
      return rows.map((r) => ({ ...r, url: urlOf.get(r.path) ?? null }));
    },
  });

/** Shrinks phone photos to at most 1600px (JPEG) so they upload fast and open fast on WhatsApp. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export async function uploadDemandPhotos(demandId: string, files: File[]) {
  for (const file of files) {
    const blob = await shrink(file);
    const ext = blob.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() || "jpg").toLowerCase().slice(0, 5);
    const path = `${demandId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, blob, { contentType: blob.type || file.type || "image/jpeg" });
    if (upErr) throw upErr;
    const { error } = await supabase.from("demand_photos").insert({ demand_id: demandId, path });
    if (error) throw error;
  }
}

/** A forwarded demand keeps the original photos (same files, new links). */
export async function copyDemandPhotos(fromDemandId: string, toDemandId: string) {
  const { data, error } = await supabase.from("demand_photos").select("path").eq("demand_id", fromDemandId);
  if (error) throw error;
  if (!data?.length) return;
  const { error: insErr } = await supabase
    .from("demand_photos")
    .insert(data.map((p) => ({ demand_id: toDemandId, path: p.path })));
  if (insErr) throw insErr;
}

export async function deleteDemandPhoto(photo: Pick<DemandPhoto, "id" | "path">) {
  const { error } = await supabase.from("demand_photos").delete().eq("id", photo.id);
  if (error) throw error;
  // The file may still be used by a forwarded demand; only remove it when no one else points to it.
  const { count } = await supabase
    .from("demand_photos")
    .select("id", { count: "exact", head: true })
    .eq("path", photo.path);
  if (!count) await supabase.storage.from(PHOTO_BUCKET).remove([photo.path]);
}
