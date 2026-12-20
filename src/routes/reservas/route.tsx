import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/reservas")({
  component: () => (
    <div className="mod-reservas min-h-screen bg-background">
      <ModuleBar current="reservas" />
      <Outlet />
    </div>
  ),
});
