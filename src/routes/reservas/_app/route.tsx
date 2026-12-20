import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ReservasNav } from "@/modules/reservas/components/ReservasNav";

export const Route = createFileRoute("/reservas/_app")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/reservas/auth" });
    return { user: data.user };
  },
  component: () => (
    <>
      <ReservasNav />
      <Outlet />
    </>
  ),
});
