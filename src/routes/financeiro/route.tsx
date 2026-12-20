import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";
import { FinanceiroNav } from "@/components/FinanceiroNav";

export const Route = createFileRoute("/financeiro")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login", search: { next: "/financeiro" } });
  },
  component: () => (
    <div className="mod-financeiro min-h-screen bg-background">
      <ModuleBar current="financeiro" />
      <FinanceiroNav />
      <BlocoGuard modulo="financeiro"><Outlet /></BlocoGuard>
    </div>
  ),
});
