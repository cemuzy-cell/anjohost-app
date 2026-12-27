import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";
import { HotelNav } from "@/modules/hotel/components/base";

export const Route = createFileRoute("/hotel")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/hotel" } });
  },
  head: () => ({ meta: [{ title: "Hotel e Hostel · Anjo Host" }] }),
  component: () => (
    <div className="min-h-screen bg-background">
      <ModuleBar current="hotel" />
      <BlocoGuard modulo="hotel">
        <HotelNav />
        <Outlet />
      </BlocoGuard>
    </div>
  ),
});
