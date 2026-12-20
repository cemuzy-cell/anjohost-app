import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";

export const Route = createFileRoute("/comissoes")({
  component: () => (
    <div className="mod-comissoes">
      <ModuleBar current="comissoes" />
      <Outlet />
    </div>
  ),
});
