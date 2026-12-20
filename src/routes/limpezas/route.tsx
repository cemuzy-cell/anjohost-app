import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/limpezas")({
  component: () => (
    <div className="mod-limpezas">
      <ModuleBar current="limpezas" />
      <BlocoGuard modulo="limpezas"><Outlet /></BlocoGuard>
    </div>
  ),
});
