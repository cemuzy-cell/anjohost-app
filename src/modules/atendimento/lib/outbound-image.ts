export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

export function imageFileError(type: string, size: number): string | null {
  if (!IMAGE_ACCEPT.split(",").includes(type)) return "Escolha uma imagem JPG, PNG ou WebP.";
  if (size <= 0 || size > IMAGE_MAX_BYTES) return "A imagem deve ter até 5 MB.";
  return null;
}

/** Validate actual content server-side, not only the browser's file type. */
export function decodeOutboundImage(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new Error("Imagem inválida. Escolha JPG, PNG ou WebP.");
  const mime = match[1] ?? "";
  const encoded = match[2] ?? "";
  if (encoded.length > Math.ceil(IMAGE_MAX_BYTES / 3) * 4) throw new Error("A imagem deve ter até 5 MB.");
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const error = imageFileError(mime, bytes.length);
  if (error) throw new Error(error);
  const signature = mime === "image/jpeg"
    ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : mime === "image/png"
      ? [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)
      : String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (!signature) throw new Error("O conteúdo do arquivo não corresponde ao formato da imagem.");
  return { bytes, mime, extension: mime === "image/jpeg" ? "jpg" : mime.split("/")[1] };
}