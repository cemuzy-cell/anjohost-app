import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type SessionUser = { id: string; email: string; name: string };

function toUser(u: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | null | undefined): SessionUser | null {
  if (!u) return null;
  const meta = u.user_metadata ?? {};
  const raw = (meta["full_name"] ?? meta["nome"] ?? meta["name"] ?? "") as string;
  const email = u.email ?? "";
  return { id: u.id, email, name: raw.trim() || email.split("@")[0] || "Você" };
}

/** Sessao unica do app (todos os modulos usam o mesmo Supabase). */
export function useSessionUser() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(toUser(data.session?.user));
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(toUser(s?.user)));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return { user, ready };
}

export function initials(name: string) {
  const parts = name.replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "A";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

export async function signOutEverywhere() {
  const { registrarUso } = await import("./historico");
  await registrarUso("saida");
  await supabase.auth.signOut();
  window.location.assign("/login");
}

/** Destino seguro depois do login (so caminhos internos). */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) return "/";
  if (next.startsWith("/login")) return "/";
  return next;
}
