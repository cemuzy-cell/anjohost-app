import { locale, moeda } from "@/lib/i18n";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";

export type Role = "master" | "supervisor" | "closer" | "operador";

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const [{ data: profile }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", u.user.id),
    ]);
    const list = (roles ?? []).map((r) => r.role as Role);
    const role: Role = list.includes("master") ? "master" : list.includes("supervisor") ? "supervisor" : list.includes("closer") ? "closer" : "operador";
    return { id: u.user.id, email: u.user.email ?? "", name: profile?.full_name ?? u.user.email ?? "", role };
  },
});

export function useMe() {
  return useQuery(meQuery);
}

export const brl = (v: number | string | null | undefined) =>
  Number(v ?? 0).toLocaleString(locale(), { style: "currency", currency: moeda() });

export const roleLabel: Record<Role, string> = { master: "Master", supervisor: "Supervisor", closer: "Closer", operador: "Operador" };

export type Calc = "percentual" | "fixo" | "manual" | "por_unidade";

/** Returns suggested commission, or null when the operator must type it (manual). */
export function suggestCommission(calc: Calc, value: number, sale: number, qty = 1) {
  if (calc === "manual") return null;
  if (calc === "por_unidade") return Math.round(value * qty * 100) / 100;
  return calc === "percentual" ? Math.round(sale * value) / 100 : value;
}

export function ruleLabel(calc: Calc, value: number | string) {
  if (calc === "manual") return "valor informado";
  if (calc === "percentual") return `${Number(value)}%`;
  if (calc === "por_unidade") return `${brl(value)} por unidade`;
  return brl(value);
}

export const calcOptions: { value: Calc; label: string }[] = [
  { value: "percentual", label: "Percentual (%)" },
  { value: "fixo", label: "Valor fixo (R$)" },
  { value: "por_unidade", label: "Por quantidade (R$/un.)" },
  { value: "manual", label: "Operador informa" },
];
