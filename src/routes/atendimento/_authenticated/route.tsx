import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";

export const Route = createFileRoute("/atendimento/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/atendimento/auth" });
    return { user: data.user };
  },
  component: () => <Outlet />,
});
