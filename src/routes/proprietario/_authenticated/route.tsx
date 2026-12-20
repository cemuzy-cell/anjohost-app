import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";

export const Route = createFileRoute("/proprietario/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/proprietario/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
