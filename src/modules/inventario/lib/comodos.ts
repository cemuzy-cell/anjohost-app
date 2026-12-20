export const COMODOS = [
  ["fachada", "Fachada / Prédio"],
  ["sala", "Sala"],
  ["quarto", "Quarto"],
  ["cozinha", "Cozinha"],
  ["banheiro", "Banheiro"],
  ["varanda", "Varanda"],
  ["area_servico", "Área de serviço"],
  ["area_comum", "Área comum"],
  ["vista", "Vista"],
  ["outros", "Outros"],
] as const;

export type Comodo = (typeof COMODOS)[number][0];
export const COMODO_KEYS = COMODOS.map((c) => c[0]) as [Comodo, ...Comodo[]];
export const comodoLabel = (k: string) => COMODOS.find((c) => c[0] === k)?.[1] ?? "Sem cômodo";
