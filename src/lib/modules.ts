// Modulos do app unico Anjo Host.
import type { Acesso, Bloco } from "@/lib/access";
import {
  BadgePercent,
  BedDouble,
  CalendarRange,
  KeyRound,
  LayoutGrid,
  MessagesSquare,
  Package,
  Sparkles,
  SunMoon,
  Target,
  Users,
  Wallet,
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
  group: "Operação" | "Comercial" | "Gestão" | "Financeiro";
  bloco: Bloco;
  /** So aparece para clientes deste tipo (sem valor = todos). */
  tipo?: "temporada" | "hotel";
};

export const MODULES: ModuleInfo[] = [
  { id: "hotel", title: "Hotel e Hostel", short: "Hotel", description: "Mapa de quartos e camas, recepção, café da manhã, conta e governança", home: "/hotel", icon: BedDouble, group: "Operação", bloco: "operacao", tipo: "hotel" },
  { id: "reservas", title: "Reservas", short: "Reservas", description: "Calendário, preços por dia e canais", home: "/reservas/hoje", icon: CalendarRange, group: "Operação", bloco: "operacao" },
  { id: "limpezas", title: "Limpezas", short: "Limpezas", description: "Agenda, checklist, fotos e equipe de limpeza", home: "/limpezas/painel", icon: Sparkles, group: "Operação", bloco: "operacao" },
  { id: "operacao", title: "Operação Dia e Noite", short: "Operação", description: "Check-ins, demandas, turnos e prestadores", home: "/operacao/painel", icon: SunMoon, group: "Operação", bloco: "operacao" },
  { id: "atendimento", title: "Atendimento", short: "Atendimento", description: "Caixa de entrada de hóspedes e supervisão", home: "/atendimento", icon: MessagesSquare, group: "Operação", bloco: "operacao" },
  { id: "inventario", title: "Inventário", short: "Inventário", description: "Acomodações, fotos, textos e vistorias", home: "/inventario", icon: Package, group: "Operação", bloco: "operacao" },
  { id: "crm", title: "CRM de Captação", short: "CRM", description: "Leads, anúncios e contratos", home: "/crm/leads", icon: Target, group: "Comercial", bloco: "comercial" },
  { id: "comissoes", title: "Comissões", short: "Comissões", description: "Vendas, campanhas e regras da equipe", home: "/comissoes/painel", icon: BadgePercent, group: "Comercial", bloco: "comercial" },
  { id: "proprietario", title: "Portal do Proprietário", short: "Proprietário", description: "Resultados, reservas e calendário do dono", home: "/proprietario/painel", icon: KeyRound, group: "Operação", bloco: "operacao", tipo: "temporada" },
  { id: "rh", title: "Equipe e RH", short: "Equipe", description: "Ponto, contracheque, férias e benefícios", home: "/rh/painel", icon: Users, group: "Gestão", bloco: "gestao" },
  { id: "financeiro", title: "Financeiro", short: "Financeiro", description: "Resultado do mês, taxas, repasses e despesas", home: "/financeiro", icon: Wallet, group: "Financeiro", bloco: "financeiro" },
];

export const HOME_ICON = LayoutGrid;

export function moduleById(id: string): ModuleInfo | undefined {
  return MODULES.find((m) => m.id === id);
}

/** Modulos que a pessoa ve: blocos liberados e o tipo do cliente (hotel nao ve proprietario; temporada nao ve hotel). */
export function modulosVisiveis(acesso: Acesso | null): ModuleInfo[] {
  if (!acesso) return MODULES.filter((m) => !m.tipo || m.tipo === "temporada");
  const tipo = acesso.tipo ?? "temporada";
  return MODULES.filter((m) => acesso.blocos.includes(m.bloco) && (!m.tipo || m.tipo === tipo));
}
