import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/rh")({
  component: () => (
    <div className="mod-rh">
      <ModuleBar current="rh" />
      <BlocoGuard modulo="rh"><Outlet /></BlocoGuard>
    </div>
  ),
});
