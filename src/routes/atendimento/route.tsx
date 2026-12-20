import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/atendimento")({
  component: () => (
    <div className="mod-atendimento">
      <ModuleBar current="atendimento" />
      <BlocoGuard modulo="atendimento"><Outlet /></BlocoGuard>
    </div>
  ),
});
