import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { AppShell } from "@/modules/limpezas/components/AppShell";

export const Route = createFileRoute("/limpezas/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/limpezas/auth" });
    return { user: data.user };
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
