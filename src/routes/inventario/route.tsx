import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/inventario")({
  component: () => (
    <div className="mod-inventario">
      <ModuleBar current="inventario" />
      <Outlet />
    </div>
  ),
});
