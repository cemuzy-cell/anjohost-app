import { MessageCircle, Phone } from "lucide-react";
import { formatPhone, whatsAppLink } from "@/modules/operacao/lib/phone";
import { cn } from "@/modules/operacao/lib/utils";

/** Guest contact from Guesty: tap the number to call, or the WhatsApp chip to message. */
export function GuestPhone({ phone, className }: { phone: string | null | undefined; className?: string }) {
  if (!phone) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <a href={`tel:${phone}`} className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary">
        <Phone className="size-3.5" /> {formatPhone(phone)}
      </a>
      <a
        href={whatsAppLink(phone)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-full bg-status-done/15 px-2 py-0.5 text-[11px] font-semibold text-status-done hover:bg-status-done/25"
      >
        <MessageCircle className="size-3" /> WhatsApp
      </a>
    </span>
  );
}
