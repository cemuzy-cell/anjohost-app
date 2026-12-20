import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/inventario")({
  component: () => (
    <div className="mod-inventario">
      <ModuleBar current="inventario" />
      <BlocoGuard modulo="inventario"><Outlet /></BlocoGuard>
    </div>
  ),
});
