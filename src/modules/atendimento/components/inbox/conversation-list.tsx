import { useMemo, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquarePlus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { canStartWhatsAppConversation, channelInfo, type Channel } from "@/modules/atendimento/lib/channels";
import { conversationsQuery, initials, meQuery, profilesQuery } from "@/modules/atendimento/lib/inbox-data";
import { syncGuestyInbox } from "@/modules/atendimento/lib/inbox.functions";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Button } from "@/modules/atendimento/components/ui/button";
import { ChannelDot } from "./channel-dot";
import { NewConversationDialog } from "./new-conversation-dialog";
import { cn } from "@/modules/atendimento/lib/utils";

type Filter = "todas" | "minhas" | "livres" | "resolvidas";
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "todas", label: "Abertas" },
  { id: "minhas", label: "Minhas" },
  { id: "livres", label: "Sem atendente" },
  { id: "resolvidas", label: "Resolvidas" },
];

export function ConversationList({ channel }: { channel: Channel }) {
  const info = channelInfo(channel);
  const { data: me } = useQuery(meQuery);
  const { data: profiles } = useQuery(profilesQuery);
  const { data: conversations, isLoading, isError, refetch } = useQuery(conversationsQuery(channel));
  const params = useParams({ strict: false }) as { conversationId?: string };
  const [filter, setFilter] = useState<Filter>("todas");
  const [q, setQ] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const sync = useServerFn(syncGuestyInbox);
  const qc = useQueryClient();

  const names = useMemo(
    () => new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || "Atendente"])),
    [profiles],
  );

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (conversations ?? []).filter((c) => {
      if (filter === "resolvidas" ? c.status !== "resolvida" : c.status !== "aberta") return false;
      if (filter === "minhas" && c.assigned_to !== me?.id) return false;
      if (filter === "livres" && c.assigned_to) return false;
      if (!term) return true;
      return [c.contact_name, c.contact_phone, c.listing_name, c.reservation_code, c.last_message_preview]
        .filter(Boolean)
        .some((v) => v?.toLowerCase().includes(term));
    });
  }, [conversations, filter, q, me?.id]);

  const refresh = async () => {
    setSyncing(true);
    try {
      const res = await sync({ data: { force: true } });
      if (!res.ok) toast.error(res.error);
      else toast.success(`Guesty atualizada · ${res.updated} conversa(s) com novidades`);
      qc.invalidateQueries({ queryKey: ["conversations"] });
    } catch {
      toast.error("Não foi possível atualizar a Guesty. Tente novamente.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <section className="flex w-full shrink-0 flex-col border-r bg-panel md:w-[340px] lg:w-[380px]">
      <header className="space-y-3 border-b px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <ChannelDot channel={channel} className="size-2.5" />
          <h1 className="flex-1 text-lg font-semibold">{info.label}</h1>
          {me && me.level !== "demo" && info.source === "guesty" && (
            <Button variant="ghost" size="icon" onClick={refresh} disabled={syncing} aria-label="Atualizar da Guesty">
              <RefreshCw className={cn(syncing && "animate-spin")} />
            </Button>
          )}
          {me && me.level !== "demo" && canStartWhatsAppConversation(channel) && (
            <Button size="sm" onClick={() => setNewOpen(true)} title="Enviar mensagem para um número novo">
              <MessageSquarePlus />
              Nova conversa
            </Button>
          )}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar hóspede, imóvel, reserva…"
            className="h-9 bg-background pl-8"
          />
        </div>
        <div className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                filter === f.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <ul className="scrollbar-thin flex-1 overflow-y-auto">
        {isLoading && <li className="p-6 text-center text-sm text-muted-foreground">Carregando…</li>}
        {isError && <li className="p-6 text-center text-sm text-destructive">Não foi possível carregar as conversas.<Button variant="link" onClick={() => void refetch()}>Tentar novamente</Button></li>}
        {!isLoading && !isError && list.length === 0 && (
          <li className="p-8 text-center text-sm text-muted-foreground">
            Nenhuma conversa aqui
            {info.source === "guesty" ? ". As conversas da Guesty chegam a cada 30 segundos." : "."}
          </li>
        )}
        {list.map((c) => {
          const active = params.conversationId === c.id;
          const assignee = c.assigned_to ? names.get(c.assigned_to) : null;
          const mine = c.assigned_to === me?.id;
          return (
            <li key={c.id}>
              <Link
                to="/atendimento/inbox/$channel/$conversationId"
                params={{ channel, conversationId: c.id }}
                className={cn(
                  "flex gap-3 border-b border-border/60 px-4 py-3 transition-colors hover:bg-accent/40",
                  active && "bg-accent/70",
                )}
              >
                <div className="relative">
                  <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
                    {initials(c.contact_name)}
                  </div>
                  {c.unread_count > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-panel bg-primary" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <p className={cn("flex-1 truncate text-sm", c.unread_count > 0 ? "font-semibold" : "font-medium")}>
                      {c.contact_name || c.contact_phone || "Contato"}
                      {c.is_group && (
                        <span className="ml-1.5 rounded-full bg-secondary px-1.5 py-0.5 align-middle text-[10px] font-medium text-secondary-foreground">
                          Grupo
                        </span>
                      )}
                    </p>
                    {c.last_message_at && (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatDistanceToNowStrict(new Date(c.last_message_at), { locale: ptBR })}
                      </span>
                    )}
                  </div>
                  {c.listing_name && (
                    <p className="truncate text-[11px] text-primary/90">{c.listing_name}</p>
                  )}
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {c.last_message_direction === "out" ? "↪ " : ""}
                    {c.last_message_preview || "Sem mensagens"}
                  </p>
                  <div className="mt-1.5">
                    {c.status === "aberta" && c.reopened_at && (
                      <span className="mr-1.5 inline-flex rounded-full bg-primary/20 px-2 py-0.5 text-[10px] font-medium text-primary">
                        Reaberta
                      </span>
                    )}
                    {assignee ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                          mine ? "bg-primary/20 text-primary" : "bg-secondary text-secondary-foreground",
                        )}
                      >
                        {mine ? "Com você" : `Com ${assignee}`}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full border border-dashed border-primary/50 px-2 py-0.5 text-[10px] text-primary">
                        Livre
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {me && me.level !== "demo" && canStartWhatsAppConversation(channel) && (
        <NewConversationDialog open={newOpen} onOpenChange={setNewOpen} channel={channel} />
      )}
    </section>
  );
}
