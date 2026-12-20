import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { fotoBlob } from "@/modules/inventario/lib/foto-blob";
import { Button } from "@/modules/inventario/components/ui/button";
import { comodoLabel } from "@/modules/inventario/lib/comodos";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_").replace(/^_|_$/g, "") || "fotos";

export function BaixarFotos({ fotos, comodos, nome }: { fotos: string[]; comodos: Record<string, string>; nome: string }) {
  const [estado, setEstado] = useState<"idle" | "gerando" | "pronto">("idle");
  const [zip, setZip] = useState<Blob | null>(null);
  const arquivo = `${slug(nome)}-fotos.zip`;

  async function gerar() {
    setEstado("gerando");
    const { default: JSZip } = await import("jszip");
    const z = new JSZip();
    let falhas = 0;
    for (const [i, ref] of fotos.entries()) {
      try {
        const blob = await fotoBlob(ref);
        if (!blob) throw new Error();
        const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
        const pasta = comodos[ref] ? slug(comodoLabel(comodos[ref]!)) : "Sem_comodo";
        z.file(`${pasta}/${String(i + 1).padStart(3, "0")}.${ext}`, blob);
      } catch {
        falhas++;
      }
    }
    if (falhas === fotos.length) {
      toast.error("Não foi possível baixar as fotos");
      setEstado("idle");
      return;
    }
    if (falhas) toast.warning(`${falhas} foto(s) de links externos não puderam ser baixadas`);
    setZip(await z.generateAsync({ type: "blob", compression: "STORE" }));
    setEstado("pronto");
  }

  if (!fotos.length) return null;
  if (estado === "pronto" && zip)
    return (
      <Button
        onClick={() => {
          downloadBlob(zip, arquivo);
          setEstado("idle");
          setZip(null);
        }}
      >
        <Download className="h-4 w-4" /> Salvar ZIP
      </Button>
    );
  return (
    <Button variant="outline" onClick={gerar} disabled={estado === "gerando"}>
      <Download className="h-4 w-4" /> {estado === "gerando" ? "Preparando…" : `Baixar fotos (${fotos.length})`}
    </Button>
  );
}
