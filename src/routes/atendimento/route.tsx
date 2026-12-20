import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/atendimento")({
  component: () => (
    <div className="mod-atendimento">
      <ModuleBar current="atendimento" />
      <Outlet />
    </div>
  ),
});
