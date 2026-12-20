import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Loader2 } from "lucide-react";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";

const BUCKET = "whatsapp-media";

/** Signed link for a stored file (1h), or the provider's own link when the file wasn't copied. */
function useMediaUrl(mediaId: string) {
  const remote = /^https?:\/\//.test(mediaId);
  return useQuery({
    queryKey: ["media-url", mediaId],
    enabled: !remote,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(mediaId, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    initialData: remote ? mediaId : undefined,
  });
}

export function hasViewableMedia(m: { media_type: string | null; media_id: string | null }) {
  return Boolean(m.media_type && m.media_id && (m.media_id.startsWith("zapi/") || /^https?:\/\//.test(m.media_id)));
}

export function MessageMedia({
  type,
  mediaId,
  name,
}: {
  type: string;
  mediaId: string;
  name: string | null;
}) {
  const { data: url, isError } = useMediaUrl(mediaId);

  if (isError) return <p className="text-xs italic opacity-70">Arquivo indisponível</p>;
  if (!url)
    return (
      <div className="flex h-24 w-40 items-center justify-center rounded-lg bg-background/20">
        <Loader2 className="size-4 animate-spin opacity-60" />
      </div>
    );

  if (type === "image" || type === "sticker") {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img
          src={url}
          alt={type === "sticker" ? "Figurinha" : "Foto"}
          loading="lazy"
          className={type === "sticker" ? "max-h-32 w-auto" : "max-h-80 w-auto max-w-full rounded-lg object-contain"}
        />
      </a>
    );
  }
  if (type === "video") {
    return <video src={url} controls preload="metadata" className="max-h-80 max-w-full rounded-lg" />;
  }
  if (type === "audio") {
    return <audio src={url} controls preload="metadata" className="w-64 max-w-full" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 rounded-lg bg-background/20 px-3 py-2 hover:bg-background/30"
    >
      <FileText className="size-5 shrink-0" />
      <span className="min-w-0 flex-1 truncate font-medium">{name || "Documento"}</span>
      <Download className="size-4 shrink-0 opacity-70" />
    </a>
  );
}
