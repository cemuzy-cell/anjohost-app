import { createFileRoute, notFound, Outlet, useParams } from "@tanstack/react-router";
import { AppShell } from "@/modules/atendimento/components/inbox/app-shell";
import { ConversationList } from "@/modules/atendimento/components/inbox/conversation-list";
import { channelInfo, isChannel } from "@/modules/atendimento/lib/channels";
import { cn } from "@/modules/atendimento/lib/utils";

export const Route = createFileRoute("/atendimento/_authenticated/inbox/$channel")({
  beforeLoad: ({ params }) => {
    if (!isChannel(params.channel)) throw notFound();
  },
  head: ({ params }) => {
    const label = isChannel(params.channel) ? channelInfo(params.channel).label : "Atendimento";
    return {
      meta: [
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { title: `${label} · Anjo Host Atendimento` },
        { name: "description", content: `Conversas de ${label} no atendimento Anjo Host.` },
        { property: "og:title", content: `${label} · Anjo Host Atendimento` },
        { property: "og:description", content: `Conversas de ${label} no atendimento Anjo Host.` },
      ],
    };
  },
  component: InboxLayout,
});

function InboxLayout() {
  const { channel } = Route.useParams();
  const child = useParams({ strict: false }) as { conversationId?: string };
  if (!isChannel(channel)) return null;
  return (
    <AppShell>
      <div className={cn("flex min-h-0 w-full md:w-auto", child.conversationId && "hidden md:flex")}>
        <ConversationList channel={channel} />
      </div>
      <div className={cn("min-w-0 flex-1", child.conversationId ? "flex" : "hidden md:flex")}>
        <Outlet />
      </div>
    </AppShell>
  );
}
