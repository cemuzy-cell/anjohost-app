import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/proprietario")({
  component: () => (
    <div className="mod-proprietario">
      <ModuleBar current="proprietario" />
      <BlocoGuard modulo="proprietario"><Outlet /></BlocoGuard>
    </div>
  ),
});
