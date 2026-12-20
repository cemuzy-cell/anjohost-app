import { createFileRoute } from "@tanstack/react-router";
import { ChatThread } from "@/modules/atendimento/components/inbox/chat-thread";
import { isChannel } from "@/modules/atendimento/lib/channels";

export const Route = createFileRoute("/atendimento/_authenticated/inbox/$channel/$conversationId")({
  head: () => ({ meta: [
    { title: "Conversa · Anjo Host Atendimento" },
    { name: "description", content: "Mensagens e atendimento da conversa Anjo Host." },
    { property: "og:title", content: "Conversa · Anjo Host Atendimento" },
    { property: "og:description", content: "Mensagens e atendimento da conversa Anjo Host." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ConversationPage,
});

function ConversationPage() {
  const { channel, conversationId } = Route.useParams();
  if (!isChannel(channel)) return null;
  return <ChatThread key={conversationId} channel={channel} conversationId={conversationId} />;
}
