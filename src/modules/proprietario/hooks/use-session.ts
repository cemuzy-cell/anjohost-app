import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";

export type Access = { userId: string | null; isAdmin: boolean; isStaff: boolean; isFinance: boolean; isSupervisor: boolean };

export function useAccess() {
  return useQuery({
    queryKey: ["access"],
    queryFn: async (): Promise<Access> => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return { userId: null, isAdmin: false, isStaff: false, isFinance: false, isSupervisor: false };
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", u.user.id);
      const r = new Set((data ?? []).map((x) => String(x.role)));
      const isAdmin = r.has("admin");
      const isFinance = isAdmin || r.has("finance");
      const isSupervisor = r.has("supervisor");
      return { userId: u.user.id, isAdmin, isFinance, isSupervisor, isStaff: isFinance || isSupervisor };
    },
  });
}

export function useIsAdmin() {
  const q = useAccess();
  return { ...q, data: q.data?.isAdmin };
}
