import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/crm/integrations/supabase/client";

export const Route = createFileRoute("/crm/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/crm/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
