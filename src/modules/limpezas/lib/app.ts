import { locale, moeda } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import type { Database } from "@/modules/limpezas/integrations/supabase/types";
import { usePreview } from "./settings";

export type Role = Database["public"]["Enums"]["app_role"];
export type AptSize = Database["public"]["Enums"]["apt_size"];
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export const SIZE_LABEL: Record<AptSize, string> = {
  studio: "Studio",
  "1q": "1 quarto",
  "2q": "2 quartos",
  "3q": "3 quartos",
  "4q": "4+ quartos",
};

export const STATUS_LABEL: Record<string, string> = {
  agendada: "Agendada",
  em_andamento: "Em andamento",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

export const ROLE_LABEL: Record<Role, string> = {
  master: "Master",
  supervisor: "Supervisão",
  cleaner: "Limpeza",
  client: "Cliente",
  maintenance: "Prestador de serviço",
  operator: "Operador",
};

export const PROFILE_LABEL = { ...ROLE_LABEL, cleaning_supervisor: "Supervisão de Limpeza" };

export { DEFAULT_CHECKLIST } from "./checklist";

export type ChecklistItem = { label: string; done: boolean };

export const brl = (n: number | string | null | undefined) =>
  Number(n ?? 0).toLocaleString(locale(), { style: "currency", currency: moeda() });

export const fmtDate = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString(locale(), { day: "2-digit", month: "short" });

export const isoDate = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

function useRealMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      ]);
      const r = (roles ?? []).map((x) => x.role as Role);
      const isMaster = r.includes("master");
      const role: Role | null = r.includes("supervisor") || isMaster
        ? "supervisor"
        : r.includes("operator")
          ? "operator"
        : r.includes("cleaner")
          ? "cleaner"
          : r.includes("client")
            ? "client"
            : r.includes("maintenance")
              ? "maintenance"
              : null;
      return { user: u.user, profile, role, isMaster, isCleaningSupervisor: r.includes("operator") && r.includes("cleaner") && !isMaster && !r.includes("supervisor") };
    },
  });
}

/** Current user. When a supervisor is in "ver como faxineira" mode, returns that cleaner's view (preview=true). */
export function useMe() {
  const q = useRealMe();
  const preview = usePreview();
  const real = q.data;
  let data: (NonNullable<typeof real> & { realRole: Role | null; preview: boolean }) | null | undefined =
    real ? { ...real, realRole: real.role, preview: false } : real;
  if (real && real.role === "supervisor" && preview) {
    data = {
      ...real,
      user: { ...real.user, id: preview.cleanerId },
      profile: real.profile ? { ...real.profile, full_name: preview.name } : real.profile,
      role: "cleaner",
      isCleaningSupervisor: false,
      realRole: "supervisor",
      preview: true,
    };
  }
  return { ...q, data };
}

export function useTeam() {
  return useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const [{ data: profiles }, { data: roles }, { data: cleared }, { data: memberships, error: membershipError }] = await Promise.all([
        supabase.from("profiles").select("*").order("full_name"),
        supabase.from("user_roles").select("*"),
        supabase.from("cleaner_clearance").select("user_id"),
        supabase.from("company_team").select("user_id, company_id"),
      ]);
      if (membershipError) throw membershipError;
      const ok = new Set((cleared ?? []).map((c) => c.user_id));
      return (profiles ?? []).map((p) => ({
        ...p,
        roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as Role),
        /** Cleaner finished courses + signed contract (or was released by the Master). */
        cleared: ok.has(p.id),
        companyIds: (memberships ?? []).filter((m) => m.user_id === p.id).map((m) => m.company_id),
      }));
    },
  });
}

/** Cleaners who can receive cleanings (finished courses and contract, or released by the Master). */
export const assignableCleaners = <T extends { id: string; roles: Role[]; cleared: boolean }>(team: T[], keepId?: string | null) =>
  team.filter((t) => t.roles.includes("cleaner") && (t.cleared || t.id === keepId));

export function useApartments() {
  return useQuery({
    queryKey: ["apartments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("apartments")
        .select("*, companies(name)")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useCompanies() {
  return useQuery({
    queryKey: ["companies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("companies").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function usePrices(enabled = true) {
  return useQuery({
    queryKey: ["prices"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("price_table").select("*").order("cleaning_type");
      if (error) throw error;
      return data;
    },
  });
}

export async function signedUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path; // foto ja publica (ex.: demonstracao)
  const { data } = await supabase.storage.from("media").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export function useSignedUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ["signed", path],
    queryFn: () => signedUrl(path),
    enabled: !!path,
    staleTime: 30 * 60 * 1000,
  });
}

export async function uploadFile(file: File, folder: string) {
  const ext = file.name.split(".").pop() || "bin";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, file, {
    contentType: file.type,
  });
  if (error) throw error;
  return path;
}
