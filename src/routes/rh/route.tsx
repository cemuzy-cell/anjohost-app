import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/rh")({
  component: () => (
    <div className="mod-rh">
      <ModuleBar current="rh" />
      <Outlet />
    </div>
  ),
});
