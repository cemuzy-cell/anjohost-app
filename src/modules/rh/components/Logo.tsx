import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export function Logo({ className = "h-12" }: { className?: string }) {
  return <img src={logo.url} alt="Anjo Host" className={`${className} w-auto`} />;
}
