import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/rh/integrations/supabase/client";

export type Role = "master" | "rh" | "gestor" | "funcionario";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Sem sessão");
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      ]);
      const r = (roles ?? []).map((x) => x.role as Role);
      return {
        id: u.user.id,
        email: u.user.email ?? "",
        profile,
        roles: r,
        isRH: r.includes("rh"),
        isGestor: r.includes("gestor"),
        isMaster: r.includes("master"),
      };
    },
  });
}

export const ENTRY_LABELS: Record<string, string> = {
  entrada: "Entrada",
  saida_intervalo: "Saída intervalo",
  volta_intervalo: "Volta intervalo",
  saida: "Saída",
};
