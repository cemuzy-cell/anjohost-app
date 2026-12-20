import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { AppShell } from "@/modules/operacao/components/app-shell";

export const Route = createFileRoute("/operacao/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/operacao/auth" });
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
