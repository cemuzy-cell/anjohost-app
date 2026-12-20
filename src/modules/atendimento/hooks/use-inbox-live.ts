import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { syncGuestyInbox } from "@/modules/atendimento/lib/inbox.functions";

/** Live updates from the database + periodic Guesty sync while the app is open. */
export function useInboxLive(enabled: boolean, allowSync = true) {
  const qc = useQueryClient();
  const sync = useServerFn(syncGuestyInbox);
  const lastError = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let listChanged = false;
    const conversations = new Set<string>();
    const threads = new Set<string>();
    const schedule = () => {
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (listChanged) void qc.invalidateQueries({ queryKey: ["conversations"] });
        for (const id of conversations) void qc.invalidateQueries({ queryKey: ["conversation", id] });
        for (const id of threads) void qc.invalidateQueries({ queryKey: ["messages", id] });
        listChanged = false;
        conversations.clear();
        threads.clear();
      }, 250);
    };
    const channel = supabase
      .channel(`inbox-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, (payload) => {
        listChanged = true;
        const id = (payload.new as { id?: string })?.id ?? (payload.old as { id?: string })?.id;
        if (id) conversations.add(id);
        schedule();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => {
        const cid = (payload.new as { conversation_id?: string })?.conversation_id;
        if (cid) { threads.add(cid); schedule(); }
      })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversation_events" },
        (payload) => {
          const cid = (payload.new as { conversation_id?: string })?.conversation_id;
          if (cid) { threads.add(cid); schedule(); }
        },
      )
      .subscribe();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [enabled, qc]);

  useEffect(() => {
    if (!enabled || !allowSync) return;
    let stopped = false;
    let running = false;
    const run = async () => {
      if (stopped || running || document.visibilityState !== "visible") return;
      running = true;
      try {
        const res = await sync({ data: {} });
        lastError.current = res.ok ? null : res.error;
        if (!res.ok) console.warn("Guesty sync:", res.error);
      } catch (e) {
        console.warn("Guesty sync failed", e);
      } finally {
        running = false;
      }
    };
    void run();
    const t = window.setInterval(run, 30_000);
    return () => {
      stopped = true;
      window.clearInterval(t);
    };
  }, [enabled, allowSync, sync]);
}
