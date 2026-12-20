import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ModuleBar } from "@/components/ModuleBar";
import { BlocoGuard } from "@/components/BlocoGuard";

export const Route = createFileRoute("/comissoes")({
  component: () => (
    <div className="mod-comissoes">
      <ModuleBar current="comissoes" />
      <BlocoGuard modulo="comissoes"><Outlet /></BlocoGuard>
    </div>
  ),
});
