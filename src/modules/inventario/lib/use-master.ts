import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/inventario/integrations/supabase/client";

export function useMaster() {
  const { data } = useQuery({
    queryKey: ["sou-master"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return false;
      const { data } = await supabase.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
      return !!data;
    },
  });
  return !!data;
}
