// Modulos do app unico Anjo Host.
import {
  BadgePercent,
  CalendarRange,
  KeyRound,
  LayoutGrid,
  MessagesSquare,
  Package,
  Sparkles,
  SunMoon,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";

export type ModuleInfo = {
  id: string;
  title: string;
  short: string;
  description: string;
  /** Primeira tela do modulo depois do login (sem pagina de apresentacao). */
  home: string;
  icon: LucideIcon;
  group: "Operação" | "Comercial" | "Gestão";
};

export const MODULES: ModuleInfo[] = [
  { id: "reservas", title: "Reservas", short: "Reservas", description: "Calendário, preços por dia e canais", home: "/reservas", icon: CalendarRange, group: "Operação" },
  { id: "limpezas", title: "Limpezas", short: "Limpezas", description: "Agenda, checklist, fotos e equipe de limpeza", home: "/limpezas/painel", icon: Sparkles, group: "Operação" },
  { id: "operacao", title: "Operação Dia e Noite", short: "Operação", description: "Check-ins, demandas, turnos e prestadores", home: "/operacao/painel", icon: SunMoon, group: "Operação" },
  { id: "atendimento", title: "Atendimento", short: "Atendimento", description: "Caixa de entrada de hóspedes e supervisão", home: "/atendimento", icon: MessagesSquare, group: "Operação" },
  { id: "inventario", title: "Inventário", short: "Inventário", description: "Acomodações, fotos, textos e vistorias", home: "/inventario", icon: Package, group: "Operação" },
  { id: "crm", title: "CRM de Captação", short: "CRM", description: "Leads, anúncios e contratos", home: "/crm/leads", icon: Target, group: "Comercial" },
  { id: "comissoes", title: "Comissões", short: "Comissões", description: "Vendas, campanhas e regras da equipe", home: "/comissoes/painel", icon: BadgePercent, group: "Comercial" },
  { id: "proprietario", title: "Portal do Proprietário", short: "Proprietário", description: "Resultados, reservas e calendário do dono", home: "/proprietario/painel", icon: KeyRound, group: "Comercial" },
  { id: "rh", title: "Equipe e RH", short: "Equipe", description: "Ponto, contracheque, férias e benefícios", home: "/rh/painel", icon: Users, group: "Gestão" },
];

export const HOME_ICON = LayoutGrid;

export function moduleById(id: string): ModuleInfo | undefined {
  return MODULES.find((m) => m.id === id);
}
