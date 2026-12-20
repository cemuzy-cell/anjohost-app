import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, ImagePlus, Loader2, X } from "lucide-react";
import { MAX_DEMAND_PHOTOS } from "@/modules/operacao/lib/constants";
import { deleteDemandPhoto, demandPhotosQuery, uploadDemandPhotos } from "@/modules/operacao/lib/photos";
import { Button } from "@/modules/operacao/components/ui/button";

function pickImages(list: FileList | null) {
  return Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
}

function AddButtons({
  onFiles,
  disabled,
  busy,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = pickImages(e.target.files);
    e.target.value = "";
    if (files.length) onFiles(files);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={handle} />
      <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={handle} />
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => camera.current?.click()}>
        <Camera /> Tirar foto
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => gallery.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Escolher fotos
      </Button>
    </div>
  );
}

function Thumb({ src, onRemove, href }: { src: string | null; onRemove?: (() => void) | undefined; href?: string | null }) {
  const img = src ? <img src={src} alt="Foto da demanda" className="size-full object-cover" loading="lazy" /> : null;
  return (
    <div className="group relative aspect-square overflow-hidden rounded-lg border bg-muted">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" aria-label="Abrir foto">
          {img}
        </a>
      ) : (
        img
      )}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remover foto"
          className="absolute right-1 top-1 rounded-full bg-background/85 p-1 text-foreground shadow"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/** Photos chosen while registering a demand; uploaded after the demand is saved. */
export function PhotoPicker({
  files,
  onChange,
  inWhatsApp = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  inWhatsApp?: boolean;
}) {
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);
  const left = MAX_DEMAND_PHOTOS - files.length;
  return (
    <div className="space-y-3">
      <AddButtons
        disabled={left <= 0}
        onFiles={(more) => {
          if (more.length > left) toast.error(`Máximo de ${MAX_DEMAND_PHOTOS} fotos por demanda`);
          onChange([...files, ...more.slice(0, left)]);
        }}
      />
      {files.length ? (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {previews.map((src, i) => (
            <Thumb key={src} src={src} onRemove={() => onChange(files.filter((_, j) => j !== i))} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Opcional · até {MAX_DEMAND_PHOTOS} fotos.{inWhatsApp ? " Vão junto no texto do WhatsApp." : ""}
        </p>
      )}
    </div>
  );
}

/** Photos of a saved demand: view, add and remove (own photos, or any if manager). */
export function DemandPhotoGallery({
  demandId,
  canAdd,
  canRemove,
}: {
  demandId: string;
  canAdd: boolean;
  canRemove: (createdBy: string | null) => boolean;
}) {
  const qc = useQueryClient();
  const { data: photos = [], isLoading } = useQuery(demandPhotosQuery(demandId));
  const [uploading, setUploading] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["demand-photos", demandId] });

  const remove = useMutation({
    mutationFn: deleteDemandPhoto,
    onSuccess: () => {
      refresh();
      toast.success("Foto removida");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function add(files: File[]) {
    const left = MAX_DEMAND_PHOTOS - photos.length;
    if (files.length > left) toast.error(`Máximo de ${MAX_DEMAND_PHOTOS} fotos por demanda`);
    const batch = files.slice(0, left);
    if (!batch.length) return;
    setUploading(true);
    try {
      await uploadDemandPhotos(demandId, batch);
      toast.success(batch.length > 1 ? `${batch.length} fotos adicionadas` : "Foto adicionada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar a foto");
    } finally {
      setUploading(false);
      refresh();
    }
  }

  return (
    <div className="mt-5 rounded-xl border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Fotos {photos.length ? `(${photos.length})` : ""}
        </div>
        {canAdd ? (
          <AddButtons onFiles={add} busy={uploading} disabled={uploading || photos.length >= MAX_DEMAND_PHOTOS} />
        ) : null}
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando fotos…</p>
      ) : photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma foto ainda.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
          {photos.map((p) => (
            <Thumb
              key={p.id}
              src={p.url}
              href={p.url}
              onRemove={
                canRemove(p.created_by)
                  ? () => { if (confirm("Remover esta foto?")) remove.mutate(p); }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
