import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { useTeam } from "./app";

export const TICKET_STATUS: { k: string; l: string; cls: string }[] = [
  { k: "aberto", l: "Abertos", cls: "bg-primary text-primary-foreground" },
  { k: "em_andamento", l: "Em andamento", cls: "bg-warning-soft text-warning" },
  { k: "concluido", l: "Concluídos", cls: "bg-success-soft text-success" },
  { k: "cancelado", l: "Cancelados", cls: "bg-muted text-muted-foreground" },
];

export const TICKET_STATUS_ONE: Record<string, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

export const PRIORITY: Record<string, { l: string; cls: string }> = {
  baixa: { l: "Baixa", cls: "bg-muted text-muted-foreground" },
  media: { l: "Média", cls: "bg-secondary text-secondary-foreground" },
  alta: { l: "Alta", cls: "bg-warning-soft text-warning" },
  urgente: { l: "Urgente", cls: "bg-primary text-primary-foreground" },
};

export function TicketStatusBadge({ status }: { status: string }) {
  const s = TICKET_STATUS.find((x) => x.k === status);
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s?.cls ?? ""}`}>{TICKET_STATUS_ONE[status] ?? status}</span>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  const p = PRIORITY[priority];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${p?.cls ?? ""}`}>{p?.l ?? priority}</span>;
}

export function useTechnicians(enabled: boolean) {
  const { data: team = [] } = useTeam();
  const { data: apps = [] } = useQuery({
    queryKey: ["applications-services"],
    enabled,
    queryFn: async () => {
      const { data } = await supabase.from("professional_applications").select("user_id, services, company_name");
      return data ?? [];
    },
  });
  if (!enabled) return [];
  return team
    .filter((p) => p.roles.includes("maintenance"))
    .map((p) => {
      const a = apps.find((x) => x.user_id === p.id);
      const name = a?.company_name || p.full_name || "—";
      return { ...p, label: a?.services.length ? `${name} · ${a.services.slice(0, 3).join(", ")}` : name };
    });
}
