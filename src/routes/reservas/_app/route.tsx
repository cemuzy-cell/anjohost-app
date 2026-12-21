import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { BlocoRequerido } from "@/components/BlocoGuard";
import { supabase } from "@/integrations/supabase/client";
import { ReservasNav, TELAS_IA } from "@/modules/reservas/components/ReservasNav";

export const Route = createFileRoute("/reservas/_app")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/reservas/auth" });
    return { user: data.user };
  },
  component: Layout,
});

function Layout() {
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, "");
  const tela = TELAS_IA[path];
  return (
    <>
      <ReservasNav />
      {tela ? (
        <BlocoRequerido bloco="ia" titulo={tela}>
          <Outlet />
        </BlocoRequerido>
      ) : (
        <Outlet />
      )}
    </>
  );
}
