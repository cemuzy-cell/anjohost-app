export function escolherCapa(fotos: string[], capa: string): string[] {
  if (!fotos.includes(capa)) return fotos;
  return [capa, ...fotos.filter((foto) => foto !== capa)];
}

export const VIDEO_BUCKET = "anuncios-videos";
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];