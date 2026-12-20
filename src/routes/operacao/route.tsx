import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/operacao")({
  component: () => (
    <div className="mod-operacao">
      <ModuleBar current="operacao" />
      <Outlet />
    </div>
  ),
});
