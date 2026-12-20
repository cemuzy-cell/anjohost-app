import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";

export const Route = createFileRoute("/atendimento/_authenticated/inbox/$channel/")({
  head: () => ({ meta: [
    { title: "Caixa de conversas · Anjo Host Atendimento" },
    { name: "description", content: "Conversas da equipe de atendimento Anjo Host." },
    { property: "og:title", content: "Caixa de conversas · Anjo Host Atendimento" },
    { property: "og:description", content: "Conversas da equipe de atendimento Anjo Host." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: EmptyThread,
});

function EmptyThread() {
  return (
    <div className="flex flex-1 items-center justify-center bg-thread p-8">
      <div className="max-w-sm text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent text-primary">
          <MessagesSquare className="size-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold">Escolha uma conversa</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Assuma uma conversa livre para responder. Todo mundo vê quem está com cada hóspede e quem
          respondeu cada mensagem.
        </p>
      </div>
    </div>
  );
}
