import { Home } from "lucide-react";
import { useFotoUrl } from "@/modules/inventario/lib/acomodacoes";

export function Foto({ src, className, alt = "" }: { src?: string | undefined; className?: string | undefined; alt?: string }) {
  if (!src)
    return (
      <div className={`flex items-center justify-center bg-ink text-brand ${className ?? ""}`}>
        <Home className="h-8 w-8 opacity-70" />
      </div>
    );
  return <FotoInner src={src} className={className} alt={alt} />;
}

function FotoInner({ src, className, alt }: { src: string; className?: string | undefined; alt: string }) {
  const url = useFotoUrl(src);
  if (!url) return <div className={`animate-pulse bg-muted ${className ?? ""}`} />;
  const src2 = url.includes("muscache.com") && !url.includes("?") ? `${url}?im_w=960` : url;
  return <img src={src2} referrerPolicy="no-referrer" alt={alt} loading="lazy" className={`object-cover ${className ?? ""}`} />;
}
