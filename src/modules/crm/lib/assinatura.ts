export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"] as const;
export const ENERGIA_ASSINATURA = "Valores do aluguel acrescidos de energia elétrica, cobrada à parte conforme o consumo.";
export const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function salvarValoresMensais(campos: string[]): (number | null)[] {
  return MESES.map((_, i) => {
    const texto = campos[i]?.trim() ?? "";
    if (!texto) return null;
    const valor = Number(texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto);
    if (!Number.isFinite(valor) || valor < 0) throw new Error(`Informe um valor válido para ${MESES[i]}`);
    return valor;
  });
}

export function resumoPreco(modalidade: string, valores: (number | null)[] | undefined, base: number | null) {
  const preenchidos = (valores ?? []).filter((v): v is number => v != null && Number.isFinite(v));
  if (modalidade === "assinatura" && preenchidos.length) return `A partir de ${moeda(Math.min(...preenchidos))}/mês`;
  return base == null ? "" : `${moeda(base)}${modalidade === "venda" ? "" : "/mês"}`;
}