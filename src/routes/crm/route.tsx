import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/crm")({
  component: () => (
    <div className="mod-crm">
      <ModuleBar current="crm" />
      <BlocoGuard modulo="crm"><Outlet /></BlocoGuard>
    </div>
  ),
});
