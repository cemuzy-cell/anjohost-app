import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Clock, Hourglass, MessageSquareReply, ShieldAlert, Timer, Users } from "lucide-react";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { AppShell } from "@/modules/atendimento/components/inbox/app-shell";
import { ChannelDot } from "@/modules/atendimento/components/inbox/channel-dot";
import { channelInfo, type Channel } from "@/modules/atendimento/lib/channels";
import {
  initials,
  meQuery,
  openConversationsQuery,
  profilesQuery,
  supervisionQuery,
  type Conversation,
  type SupervisionPeriod,
} from "@/modules/atendimento/lib/inbox-data";
import {
  attendances,
  average,
  businessMs,
  formatDuration,
  isHumanReply,
  median,
  responseTurns,
  startOfLocalDay,
} from "@/modules/atendimento/lib/metrics";
import { cn } from "@/modules/atendimento/lib/utils";

const TITLE = "Supervisão · Anjo Host Atendimento";
const DESC = "TMA, tempo até resposta (08h–22h), chats abertos e respostas de toda a equipe Anjo Host.";

export const Route = createFileRoute("/atendimento/_authenticated/supervisao")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupervisionPage,
});

const PERIODS: Array<{ id: SupervisionPeriod; label: string }> = [
  { id: "hoje", label: "Hoje" },
  { id: "7d", label: "7 dias" },
  { id: "30d", label: "30 dias" },
];

const GOAL_MS = 15 * 60_000;
const LATE_MS = 30 * 60_000;
const GUESTY = "__guesty";

function periodStart(p: SupervisionPeriod) {
  if (p === "hoje") return startOfLocalDay();
  const days = p === "7d" ? 7 : 30;
  return Math.floor((Date.now() - days * 864e5) / 60_000) * 60_000;
}

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

function SupervisionPage() {
  const { data: me } = useQuery(meQuery);
  return (
    <AppShell>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {me && !me.isAdmin ? (
          <div className="mx-auto max-w-md px-6 py-24 text-center">
            <ShieldAlert className="mx-auto size-10 text-primary" />
            <h1 className="mt-4 text-2xl font-semibold">Só para Supervisão e Master</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              A supervisão mostra os atendimentos de toda a equipe. Peça acesso à Supervisão ou ao Master.
            </p>
          </div>
        ) : (
          <Supervision />
        )}
      </div>
    </AppShell>
  );
}

function Supervision() {
  const [period, setPeriod] = useState<SupervisionPeriod>("hoje");
  const from = useMemo(() => periodStart(period), [period]);
  const now = useNow();
  const { data, isLoading } = useQuery(supervisionQuery(from));
  const { data: open } = useQuery(openConversationsQuery);
  const { data: profiles } = useQuery(profilesQuery);

  const names = useMemo(
    () => new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || "Atendente"])),
    [profiles],
  );
  const responderName = (id: string | null, via?: string | null) =>
    id ? (names.get(id) ?? "Atendente") : via === "guesty" ? "Pela Guesty" : "Outro";

  const stats = useMemo(() => {
    const messages = data?.messages ?? [];
    const turns = responseTurns(messages);
    const answered = turns.filter((t) => t.repliedAt !== null && t.repliedAt >= from);
    const waits = answered.map((t) => t.waitMs!);
    const atts = attendances(messages, data?.events ?? []).filter((a) => a.resolvedAt >= from);
    const replies = messages.filter((m) => isHumanReply(m) && new Date(m.created_at).getTime() >= from);
    const pending = new Map<string, number>();
    for (const t of turns) if (t.repliedAt === null) pending.set(t.conversationId, t.askedAt);
    const turnByReply = new Map(answered.map((t) => [t.replyMessageId!, t]));

    type Row = { replies: number; waits: number[]; tma: number[]; open: number };
    const people = new Map<string, Row>();
    const row = (k: string) => {
      let r = people.get(k);
      if (!r) people.set(k, (r = { replies: 0, waits: [], tma: [], open: 0 }));
      return r;
    };
    for (const m of replies) row(m.sent_by ?? GUESTY).replies++;
    for (const t of answered) row(t.responderId ?? GUESTY).waits.push(t.waitMs!);
    for (const a of atts) if (a.resolverId) row(a.resolverId).tma.push(a.durationMs);
    for (const c of open ?? []) if (c.assigned_to) row(c.assigned_to).open++;

    return {
      avgWait: average(waits),
      medianWait: median(waits),
      withinGoal: waits.length ? waits.filter((w) => w <= GOAL_MS).length / waits.length : null,
      answered: answered.length,
      tma: average(atts.map((a) => a.durationMs)),
      resolved: atts.length,
      replies,
      pending,
      turnByReply,
      people: [...people.entries()]
        .map(([id, r]) => ({ id, ...r, avgWait: average(r.waits), tma: average(r.tma) }))
        .sort((a, b) => b.replies - a.replies || b.open - a.open),
    };
  }, [data, open, from]);

  const waitingNow = (open ?? []).filter((c) => waitStart(c, stats.pending) !== null).length;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <h1 className="text-3xl font-semibold">Supervisão</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tempos contados só na jornada de atendimento, das 08h às 22h. Mensagens automáticas não
            contam como resposta.
          </p>
        </div>
        <div className="flex gap-1 rounded-full border bg-card p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                period === p.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          icon={<Timer className="size-4" />}
          label="TMA"
          value={formatDuration(stats.tma)}
          hint={stats.resolved ? `${stats.resolved} atendimento(s) resolvido(s)` : "Nenhuma conversa resolvida no período"}
          loading={isLoading}
        />
        <Kpi
          icon={<Clock className="size-4" />}
          label="Tempo médio até resposta"
          value={formatDuration(stats.avgWait)}
          hint={`Mediana ${formatDuration(stats.medianWait)} · ${stats.answered} resposta(s) a hóspedes`}
          loading={isLoading}
        />
        <Kpi
          icon={<MessageSquareReply className="size-4" />}
          label="Respondidas em até 15 min"
          value={stats.withinGoal === null ? "—" : `${Math.round(stats.withinGoal * 100)}%`}
          hint={`${stats.replies.length} mensagem(ns) enviada(s) pela equipe`}
          loading={isLoading}
        />
        <Kpi
          icon={<Hourglass className="size-4" />}
          label="Aguardando resposta agora"
          value={String(waitingNow)}
          hint={`${open?.length ?? 0} chat(s) aberto(s) · ${(open ?? []).filter((c) => !c.assigned_to).length} sem atendente`}
          loading={!open}
        />
      </div>

      <section className="mt-8">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Por atendente</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-[11px] tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2.5 font-medium">Atendente</th>
                <th className="px-3 py-2.5 text-right font-medium">Chats abertos</th>
                <th className="px-3 py-2.5 text-right font-medium">Mensagens enviadas</th>
                <th className="px-3 py-2.5 text-right font-medium">Tempo médio até resposta</th>
                <th className="px-4 py-2.5 text-right font-medium">TMA</th>
              </tr>
            </thead>
            <tbody>
              {stats.people.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    {isLoading ? "Carregando…" : "Sem atendimentos no período."}
                  </td>
                </tr>
              )}
              {stats.people.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-7 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold">
                        {p.id === GUESTY ? "G" : initials(names.get(p.id))}
                      </div>
                      <span className="font-medium">{p.id === GUESTY ? "Pela Guesty (fora do app)" : responderName(p.id)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{p.open}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{p.replies}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatDuration(p.avgWait)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatDuration(p.tma)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <OpenChats pending={stats.pending} names={names} now={now} />
        <RecentReplies
          replies={stats.replies}
          turnByReply={stats.turnByReply}
          responderName={responderName}
        />
      </div>
    </div>
  );
}


function waitStart(c: Conversation, pending: Map<string, number>) {
  const p = pending.get(c.id);
  if (p !== undefined) return p;
  if (c.last_message_direction === "in" && c.last_inbound_at) return new Date(c.last_inbound_at).getTime();
  return null;
}

function OpenChats({ pending, names, now }: { pending: Map<string, number>; names: Map<string, string>; now: number }) {
  const { data: open, isLoading } = useQuery(openConversationsQuery);
  const [who, setWho] = useState<string>("todos");

  const rows = useMemo(() => {
    return (open ?? [])
      .map((c) => {
        const since = waitStart(c, pending);
        return { c, wait: since === null ? null : businessMs(since, now) };
      })
      .filter(({ c, wait }) =>
        who === "todos" ? true : who === "livres" ? !c.assigned_to : who === "aguardando" ? wait !== null : c.assigned_to === who,
      )
      .sort((a, b) => (b.wait ?? -1) - (a.wait ?? -1));
  }, [open, pending, now, who]);

  const assignees = useMemo(
    () => [...new Set((open ?? []).map((c) => c.assigned_to).filter(Boolean) as string[])],
    [open],
  );

  return (
    <section className="min-w-0">
      <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        <Users className="size-4" /> Chats abertos de todos
      </h2>
      <div className="scrollbar-thin mt-3 flex gap-1 overflow-x-auto pb-1">
        {[
          { id: "todos", label: "Todos" },
          { id: "aguardando", label: "Aguardando resposta" },
          { id: "livres", label: "Sem atendente" },
          ...assignees.map((id) => ({ id, label: names.get(id) ?? "Atendente" })),
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setWho(f.id)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
              who === f.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <ul className="mt-2 divide-y divide-border/60 rounded-xl border bg-card">
        {isLoading && <li className="p-6 text-center text-sm text-muted-foreground">Carregando…</li>}
        {!isLoading && rows.length === 0 && (
          <li className="p-6 text-center text-sm text-muted-foreground">Nenhum chat aqui.</li>
        )}
        {rows.slice(0, 150).map(({ c, wait }) => (
          <li key={c.id}>
            <Link
              to="/atendimento/inbox/$channel/$conversationId"
              params={{ channel: c.channel, conversationId: c.id }}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
            >
              <ChannelDot channel={c.channel as Channel} className="size-2.5" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {c.contact_name || c.contact_phone || "Contato"}
                  <span className="ml-2 text-[11px] font-normal text-muted-foreground">
                    {channelInfo(c.channel as Channel).short}
                    {c.listing_name ? ` · ${c.listing_name}` : ""}
                  </span>
                </p>
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {c.last_message_direction === "out" ? "↪ " : ""}
                  {c.last_message_preview || "Sem mensagens"}
                </p>
              </div>
              <div className="w-36 shrink-0 text-right">
                {c.assigned_to ? (
                  <p className="truncate text-xs font-medium">{names.get(c.assigned_to) ?? "Atendente"}</p>
                ) : (
                  <p className="text-xs text-primary">Livre</p>
                )}
                {wait !== null ? (
                  <p
                    className={cn(
                      "text-[11px] font-semibold tabular-nums",
                      wait > LATE_MS ? "text-destructive" : wait > GOAL_MS ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    esperando {formatDuration(wait)}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">respondida</p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Reply = { id: string; conversation_id: string; sent_by: string | null; sent_via: string; body: string; created_at: string };

function RecentReplies({
  replies,
  turnByReply,
  responderName,
}: {
  replies: Reply[];
  turnByReply: Map<string, { waitMs: number | null }>;
  responderName: (id: string | null, via?: string | null) => string;
}) {
  const latest = useMemo(() => [...replies].reverse().slice(0, 40), [replies]);
  const ids = useMemo(() => [...new Set(latest.map((r) => r.conversation_id))], [latest]);
  const { data: convs } = useQuery({
    queryKey: ["conversations", "by-ids", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select("id, channel, contact_name, contact_phone")
        .in("id", ids);
      if (error) throw error;
      return new Map(data.map((c) => [c.id, c]));
    },
  });

  return (
    <section className="min-w-0">
      <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        <MessageSquareReply className="size-4" /> Últimas respostas da equipe
      </h2>
      <ul className="mt-3 space-y-2">
        {latest.length === 0 && (
          <li className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            Nenhuma resposta no período.
          </li>
        )}
        {latest.map((r) => {
          const c = convs?.get(r.conversation_id);
          const wait = turnByReply.get(r.id)?.waitMs;
          return (
            <li key={r.id}>
              <Link
                to="/atendimento/inbox/$channel/$conversationId"
                params={{ channel: c?.channel ?? "airbnb", conversationId: r.conversation_id }}
                disabled={!c}
                className="block rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-accent/40"
              >
                <div className="flex items-center gap-2 text-xs">
                  {c && <ChannelDot channel={c.channel as Channel} />}
                  <span className="font-semibold">{responderName(r.sent_by, r.sent_via)}</span>
                  <span className="text-muted-foreground">para {c?.contact_name || c?.contact_phone || "contato"}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                    {formatDistanceToNowStrict(new Date(r.created_at), { locale: ptBR, addSuffix: true })}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm">{r.body || "(mídia)"}</p>
                {wait != null && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Respondeu em <span className="font-medium text-foreground">{formatDuration(wait)}</span>
                  </p>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  loading,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </p>
      <p className="mt-2 font-display text-2xl font-semibold tabular-nums">{loading ? "…" : value}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}
