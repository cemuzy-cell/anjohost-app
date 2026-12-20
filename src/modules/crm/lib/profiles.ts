import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/crm/integrations/supabase/client";

export function useProfiles() {
  return useQuery({
    queryKey: ["profiles"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (u.user) {
        await supabase.from("profiles").upsert(
          { id: u.user.id, email: u.user.email ?? null, nome: (u.user.user_metadata?.['nome'] as string) || u.user.email?.split("@")[0] || "" },
          { onConflict: "id", ignoreDuplicates: true },
        );
      }
      const { data, error } = await supabase.rpc("list_team_names");
      if (error) throw error;
      const list = (data ?? []).map((p) => ({ ...p, email: null as string | null }));
      return { list, me: u.user?.id ?? null };
    },
  });
}
