import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/crm")({
  component: () => (
    <div className="mod-crm">
      <ModuleBar current="crm" />
      <Outlet />
    </div>
  ),
});
