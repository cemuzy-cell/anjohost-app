import { cn } from "@/modules/atendimento/lib/utils";
import type { Channel } from "@/modules/atendimento/lib/channels";

const DOT: Record<Channel, string> = {
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  whatsapp_hospede: "bg-ch-whatsapp",
  whatsapp_proprietario: "bg-ch-owner",
  guesty_outros: "bg-ch-other",
};

export function ChannelDot({ channel, className }: { channel: Channel; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", DOT[channel], className)} />;
}
