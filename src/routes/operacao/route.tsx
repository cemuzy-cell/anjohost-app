import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/operacao")({
  component: () => (
    <div className="mod-operacao">
      <ModuleBar current="operacao" />
      <BlocoGuard modulo="operacao"><Outlet /></BlocoGuard>
    </div>
  ),
});
