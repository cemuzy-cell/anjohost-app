import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/proprietario")({
  component: () => (
    <div className="mod-proprietario">
      <ModuleBar current="proprietario" />
      <Outlet />
    </div>
  ),
});
