import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { AppShell } from "@/modules/rh/components/AppShell";

export const Route = createFileRoute("/rh/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/rh/auth" });
    return { user: data.user };
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
