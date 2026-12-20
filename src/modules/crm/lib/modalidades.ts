export const MODALIDADES = [
  { value: "venda", label: "Venda", titulo: "Imóveis à venda", sufixo: "" },
  { value: "locacao", label: "Locação tradicional", titulo: "Locação tradicional", sufixo: "/mês" },
  { value: "assinatura", label: "Aluguel por assinatura", titulo: "Aluguel por assinatura", sufixo: "/mês" },
] as const;
export type Modalidade = (typeof MODALIDADES)[number]["value"];
export const modalidadeInfo = (v: string | null | undefined) => MODALIDADES.find((m) => m.value === v) ?? MODALIDADES[0];
