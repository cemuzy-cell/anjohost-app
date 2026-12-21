import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import type { Database } from "@/modules/operacao/integrations/supabase/types";
import type { AppRole, StaffTeam } from "@/modules/operacao/lib/constants";

export type Demand = Database["public"]["Tables"]["demands"]["Row"];
export type DemandUpdate = Database["public"]["Tables"]["demand_updates"]["Row"];
export type Handover = Database["public"]["Tables"]["shift_handovers"]["Row"];
export type Checkin = Database["public"]["Tables"]["checkins"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Listing = Database["public"]["Tables"]["pms_listings"]["Row"];

export type Me = {
  id: string;
  email: string;
  profile: Profile | null;
  role: AppRole | null;
  workStart: number | null;
  workEnd: number | null;
};

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<Me | null> => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return null;
    const [{ data: profile }, { data: rolesRows }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role, work_start, work_end").eq("user_id", user.id),
    ]);
    // Uma pessoa pode ter varios papeis (ex.: master + supervisor): vale o mais alto.
    const ORDEM = ["master", "supervisor", "admin", "gestor", "operador", "operator", "estagiario"];
    const roles = (rolesRows ?? []) as { role: string; work_start: number | null; work_end: number | null }[];
    const roleRow = [...roles].sort((a, b) => (ORDEM.indexOf(a.role) + 99) % 99 - (ORDEM.indexOf(b.role) + 99) % 99)[0] ?? null;
    // Papeis de outros modulos viram o equivalente da Operacao.
    const EQUIV: Record<string, Me["role"]> = { master: "master", supervisor: "supervisor", admin: "supervisor", gestor: "supervisor", operador: "operador", operator: "operador", estagiario: "estagiario" };
    return {
      id: user.id,
      email: user.email ?? "",
      profile,
      role: roleRow ? EQUIV[roleRow.role] ?? null : null,
      workStart: roleRow?.work_start ?? null,
      workEnd: roleRow?.work_end ?? null,
    };
  },
});

export type TeamMember = Profile & {
  role: AppRole | null;
  team: StaffTeam | null;
  work_start: number | null;
  work_end: number | null;
};

export const teamQuery = queryOptions({
  queryKey: ["team"],
  queryFn: async (): Promise<TeamMember[]> => {
    const [{ data: profiles, error }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("user_roles").select("user_id, role, team, work_start, work_end"),
    ]);
    if (error) throw error;
    const map = new Map((roles ?? []).map((r) => [r.user_id, r]));
    return (profiles ?? []).map((p) => ({
      ...p,
      role: map.get(p.id)?.role ?? null,
      team: map.get(p.id)?.team ?? null,
      work_start: map.get(p.id)?.work_start ?? null,
      work_end: map.get(p.id)?.work_end ?? null,
    }));
  },
});

export const demandsQuery = queryOptions({
  queryKey: ["demands"],
  queryFn: async (): Promise<Demand[]> => {
    const { data, error } = await supabase
      .from("demands")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    return data ?? [];
  },
});

export const demandQuery = (id: string) =>
  queryOptions({
    queryKey: ["demands", id],
    queryFn: async () => {
      const [{ data: demand, error }, { data: updates }] = await Promise.all([
        supabase.from("demands").select("*").eq("id", id).maybeSingle(),
        supabase
          .from("demand_updates")
          .select("*")
          .eq("demand_id", id)
          .order("created_at", { ascending: false }),
      ]);
      if (error) throw error;
      return { demand, updates: updates ?? [] };
    },
  });

export const handoversQuery = queryOptions({
  queryKey: ["handovers"],
  queryFn: async (): Promise<Handover[]> => {
    const { data, error } = await supabase
      .from("shift_handovers")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) throw error;
    return data ?? [];
  },
});

export const checkinsQuery = (fromIso: string, toIso: string) =>
  queryOptions({
    queryKey: ["checkins", fromIso, toIso],
    queryFn: async (): Promise<Checkin[]> => {
      const { data, error } = await supabase
        .from("checkins")
        .select("*")
        .gte("checkin_at", fromIso)
        .lt("checkin_at", toIso)
        .order("checkin_at");
      if (error) throw error;
      return data ?? [];
    },
  });

/** Demands registered in [from, to) and demands finalized in [from, to). */
export const demandsReportQuery = (fromIso: string, toIso: string) =>
  queryOptions({
    queryKey: ["demands", "report", fromIso, toIso],
    queryFn: async (): Promise<{ created: Demand[]; finalized: Demand[] }> => {
      const [created, finalized] = await Promise.all([
        supabase
          .from("demands")
          .select("*")
          .gte("created_at", fromIso)
          .lt("created_at", toIso)
          .order("created_at")
          .limit(5000),
        supabase
          .from("demands")
          .select("*")
          .gte("finalized_at", fromIso)
          .lt("finalized_at", toIso)
          .order("finalized_at")
          .limit(5000),
      ]);
      if (created.error) throw created.error;
      if (finalized.error) throw finalized.error;
      return { created: created.data ?? [], finalized: finalized.data ?? [] };
    },
  });

export type DailyShift = Database["public"]["Tables"]["daily_shifts"]["Row"];

/** Shifts declared for one local day (YYYY-MM-DD, Rio time). */
export const dailyShiftsQuery = (dateKey: string) =>
  queryOptions({
    queryKey: ["daily_shifts", dateKey],
    queryFn: async (): Promise<DailyShift[]> => {
      const { data, error } = await supabase.from("daily_shifts").select("*").eq("work_date", dateKey);
      if (error) throw error;
      return data ?? [];
    },
  });

/** Active Pms apartments, by name. */
export const listingsQuery = queryOptions({
  queryKey: ["listings"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<Listing[]> => {
    const { data, error } = await supabase
      .from("pms_listings")
      .select("*")
      .eq("active", true)
      .order("name");
    if (error) throw error;
    return data ?? [];
  },
});

/** Reservations of one apartment staying now or arriving in the next 14 days. */
export const canalQuery = (listingId: string) =>
  queryOptions({
    queryKey: ["canal", listingId],
    queryFn: async (): Promise<Checkin[]> => {
      const now = new Date();
      const ahead = new Date(now.getTime() + 14 * 86_400_000);
      const { data, error } = await supabase
        .from("checkins")
        .select("*")
        .eq("listing_id", listingId)
        .neq("status", "cancelado")
        .gt("checkout_at", now.toISOString())
        .lte("checkin_at", ahead.toISOString())
        .order("checkin_at")
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

export const checkinQuery = (id: string) =>
  queryOptions({
    queryKey: ["checkin", id],
    queryFn: async (): Promise<Checkin | null> => {
      const { data, error } = await supabase.from("checkins").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export type Provider = Database["public"]["Tables"]["service_providers"]["Row"];

/** Specialized service providers registry, by name. */
export const providersQuery = queryOptions({
  queryKey: ["providers"],
  queryFn: async (): Promise<Provider[]> => {
    const { data, error } = await supabase.from("service_providers").select("*").order("name");
    if (error) throw error;
    return data ?? [];
  },
});

export function nameOf(team: TeamMember[] | undefined, id: string | null | undefined) {
  if (!id) return "—";
  const p = team?.find((t) => t.id === id);
  return p?.full_name || p?.email || "Usuário";
}
