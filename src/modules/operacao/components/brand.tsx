import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };
import { cn } from "@/modules/operacao/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return <img src={logo.url} alt="Anjo Host" className={cn("h-9 w-auto", className)} />;
}

export function AppWordmark({ className }: { className?: string }) {
  return (
    <div className={cn("leading-none", className)}>
      <div className="font-display text-sm font-semibold tracking-tight text-foreground">
        Operação
      </div>
      <div className="mt-1 text-[11px] font-medium uppercase tracking-[0.2em] text-primary">
        Day &amp; Night
      </div>
    </div>
  );
}
