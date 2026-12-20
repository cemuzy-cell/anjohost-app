import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/limpezas")({
  component: () => (
    <div className="mod-limpezas">
      <ModuleBar current="limpezas" />
      <Outlet />
    </div>
  ),
});
