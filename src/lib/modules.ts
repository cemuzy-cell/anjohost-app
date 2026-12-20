// Modulos do app unico Anjo Host.
export type ModuleInfo = { id: string; title: string; description: string };

export const MODULES: ModuleInfo[] = [
  { id: "reservas", title: "Reservas", description: "Calendário de reservas e precificação por dia" },
  { id: "limpezas", title: "Limpezas", description: "Calendário, checklist, fotos e equipe de limpeza" },
  { id: "crm", title: "CRM de Captação", description: "Leads de captação, anúncios e contratos" },
  { id: "inventario", title: "Inventário", description: "Acomodações, fotos, textos e vistorias" },
  { id: "rh", title: "Equipe e RH", description: "Ponto, contracheque, férias e benefícios" },
  { id: "proprietario", title: "Portal do Proprietário", description: "Reservas, resultados e calendário do proprietário" },
  { id: "comissoes", title: "Comissões", description: "Comissões, campanhas e regras da equipe" },
  { id: "operacao", title: "Operação Dia e Noite", description: "Check-ins, demandas, turnos e prestadores" },
  { id: "atendimento", title: "Atendimento", description: "Caixa de entrada de hóspedes e supervisão" }
];
