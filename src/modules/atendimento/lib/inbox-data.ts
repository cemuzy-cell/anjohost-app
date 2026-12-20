// Client-side reads (RLS applies) and attendant actions.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import type { Channel } from "@/modules/atendimento/lib/channels";
import { levelOf, type Level } from "@/modules/atendimento/lib/access-levels";
import { demoConversations, demoThread } from "@/modules/atendimento/lib/demo-inbox";

export type Conversation = Database["public"]["Tables"]["conversations"]["Row"];
export type Message = Database["public"]["Tables"]["messages"]["Row"];
export type ConversationEvent = Database["public"]["Tables"]["conversation_events"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export type Me = {
  id: string;
  email: string | null;
  profile: Profile | null;
  /** Supervisão or Master. */
  isAdmin: boolean;
  isMaster: boolean;
  level: Level;
};

async function readMe(): Promise<Me | null> {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return null;
    const [{ data: profile, error: profileError }, { data: roles, error: rolesError }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    if (profileError) throw profileError;
    if (rolesError) throw rolesError;
    const level = levelOf((roles ?? []).map((r) => r.role));
    return {
      id: user.id,
      email: user.email ?? null,
      profile: profile ?? null,
      isAdmin: level === "master" || level === "supervisao",
      isMaster: level === "master",
      level,
    };
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: readMe,
  staleTime: 60_000,
});

export const profilesQuery = queryOptions({
  queryKey: ["profiles"],
  queryFn: async ({ client }) => {
    const me = await client.fetchQuery(meQuery);
    if (me?.level === "demo") return me.profile ? [me.profile] : [];
    const { data, error } = await supabase.from("profiles").select("*").order("full_name");
    if (error) throw error;
    return data;
  },
  staleTime: 60_000,
});

export const rolesQuery = queryOptions({
  queryKey: ["roles"],
  queryFn: async () => {
    const { data, error } = await supabase.from("user_roles").select("user_id, role");
    if (error) throw error;
    return data;
  },
});

export const conversationsQuery = (channel: Channel) =>
  queryOptions({
    queryKey: ["conversations", channel],
    staleTime: 10_000,
    queryFn: async ({ client }) => {
      if ((await client.fetchQuery(meQuery))?.level === "demo") return demoConversations.filter((c) => c.channel === channel);
      const { data, error } = await supabase
        .from("conversations")
        .select("*")
        .eq("channel", channel)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(300);
      if (error) throw error;
      return data;
    },
  });

export const channelCountsQuery = queryOptions({
  queryKey: ["conversations", "counts"],
  staleTime: 10_000,
  queryFn: async ({ client }) => {
    const isDemo = (await client.fetchQuery(meQuery))?.level === "demo";
    const { data, error } = isDemo ? { data: demoConversations.filter((c) => c.status === "aberta"), error: null } : await supabase
      .from("conversations")
      .select("channel, unread_count, assigned_to")
      .eq("status", "aberta")
      .limit(1000);
    if (error) throw error;
    const counts: Record<string, { unread: number; open: number; free: number }> = {};
    for (const row of data) {
      const c = (counts[row.channel] ??= { unread: 0, open: 0, free: 0 });
      c.open++;
      if (row.unread_count > 0) c.unread++;
      if (!row.assigned_to) c.free++;
    }
    return counts;
  },
});

export const conversationQuery = (id: string) =>
  queryOptions({
    queryKey: ["conversation", id],
    staleTime: 10_000,
    queryFn: async ({ client }) => {
      if ((await client.fetchQuery(meQuery))?.level === "demo") {
        const conv = demoConversations.find((c) => c.id === id);
        if (!conv) throw new Error("Conversa não disponível no acesso Demo.");
        return conv;
      }
      const { data, error } = await supabase.from("conversations").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

export const messagesQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ["messages", conversationId],
    staleTime: 10_000,
    queryFn: async ({ client }) => {
      if ((await client.fetchQuery(meQuery))?.level === "demo") return demoThread(conversationId);
      const [{ data: messages, error }, { data: events, error: evErr }] = await Promise.all([
        supabase
          .from("messages")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(500),
        supabase
          .from("conversation_events")
          .select("*")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: true }),
      ]);
      if (error) throw error;
      if (evErr) throw evErr;
      return { messages: (messages ?? []).reverse(), events: events ?? [] };
    },
  });

async function rpcOrThrow(p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(error.message);
}

export const actions = {
  claim: (id: string) => rpcOrThrow(supabase.rpc("claim_conversation", { p_id: id })),
  release: (id: string) => rpcOrThrow(supabase.rpc("release_conversation", { p_id: id })),
  transfer: (id: string, userId: string) =>
    rpcOrThrow(supabase.rpc("transfer_conversation", { p_id: id, p_user: userId })),
  setStatus: (id: string, status: "aberta" | "resolvida") =>
    rpcOrThrow(supabase.rpc("set_conversation_status", { p_id: id, p_status: status })),
  markRead: (id: string) => rpcOrThrow(supabase.rpc("mark_conversation_read", { p_id: id })),
};

export const openConversationsQuery = queryOptions({
  queryKey: ["conversations", "open-all"],
  staleTime: 10_000,
  queryFn: async ({ client }) => {
    if ((await client.fetchQuery(meQuery))?.level === "demo") return demoConversations.filter((c) => c.status === "aberta");
    const { data, error } = await supabase
      .from("conversations")
      .select("*")
      .eq("status", "aberta")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .limit(1000);
    if (error) throw error;
    return data;
  },
});

export type SupervisionPeriod = "hoje" | "7d" | "30d";

const PAGE = 1000;
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let i = 0; i < 30; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/** Messages and resolutions for the period, plus 7 days before it so waits that began earlier are measured. */
export const supervisionQuery = (from: number) =>
  queryOptions({
    queryKey: ["supervision", from],
    queryFn: async ({ client }) => {
      if ((await client.fetchQuery(meQuery))?.level === "demo") return { messages: [], events: [] };
      const since = new Date(from - 7 * 864e5).toISOString();
      const [messages, events] = await Promise.all([
        fetchAll((a, b) =>
          supabase
            .from("messages")
            .select("id, conversation_id, direction, sent_via, sent_by, sender_name, body, created_at")
            .gte("created_at", since)
            .order("created_at", { ascending: true })
            .range(a, b),
        ),
        fetchAll((a, b) =>
          supabase
            .from("conversation_events")
            .select("conversation_id, kind, actor_id, created_at")
            .eq("kind", "resolveu")
            .gte("created_at", since)
            .order("created_at", { ascending: true })
            .range(a, b),
        ),
      ]);
      return { messages, events };
    },
    refetchInterval: 30_000,
  });

export function initials(name?: string | null) {
  const parts = (name ?? "?").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

/** Investor Hub owners/apartments the team linked to an owner conversation. */
export const hubLinksQuery = (conversationId: string) =>
  queryOptions({
    queryKey: ["hub-links", conversationId],
    queryFn: async ({ client }) => {
      if ((await client.fetchQuery(meQuery))?.level === "demo") return [];
      const { data, error } = await supabase
        .from("conversation_hub_links")
        .select("id, kind, hub_id, label, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at");
      if (error) throw error;
      return data as Array<{ id: string; kind: "owner" | "property"; hub_id: string; label: string; created_at: string }>;
    },
  });
