// Simulador de impostos (estimativa) para aluguel por temporada. Regras vigentes em 2026:
// - IRPF: tabela progressiva mensal (Lei 15.191/2025) + redução da Lei 15.270/2025 (isenção até R$ 5 mil, redutor até R$ 7.350).
// - Lucro Presumido: presunção de 32% (IRPJ e CSLL), +10% no percentual sobre a receita anual acima de R$ 5 mi (LC 224/2025).
// - Dividendos: IRRF de 10% quando a mesma PJ paga mais de R$ 50 mil no mês à mesma pessoa física (Lei 15.270/2025).
// - Simples Nacional: Anexos III e V (fator R). Locação de imóveis próprios é vedada no Simples (LC 123, art. 17, XV).
// Tudo puro, sem banco. Valores mensais.

import { calcular, type Imovel, type Lancamento, type Reserva } from "./calc";

const r2 = (n: number) => Math.round(n * 100) / 100;

export const IRPF_2026 = {
  faixas: [
    { ate: 2428.8, aliq: 0, deduzir: 0 },
    { ate: 2826.65, aliq: 0.075, deduzir: 182.16 },
    { ate: 3751.05, aliq: 0.15, deduzir: 394.16 },
    { ate: 4664.68, aliq: 0.225, deduzir: 675.49 },
    { ate: Infinity, aliq: 0.275, deduzir: 908.73 },
  ],
  descontoSimplificado: 607.2,
  reducaoAte5mil: 312.89,
  reducaoA: 978.62,
  reducaoB: 0.133145,
};

/** IR mensal pela tabela progressiva com a redução de 2026. `rendimento` = rendimentos tributáveis do mês. */
export function irMensal(rendimento: number, deducoesLegais = 0): { base: number; tabela: number; reducao: number; imposto: number } {
  const t = IRPF_2026;
  const rend = Math.max(0, rendimento);
  const base = Math.max(0, rend - Math.max(deducoesLegais, t.descontoSimplificado));
  const f = t.faixas.find((x) => base <= x.ate)!;
  const tabela = Math.max(0, base * f.aliq - f.deduzir);
  let reducao = 0;
  if (rend <= 5000) reducao = Math.min(tabela, t.reducaoAte5mil);
  else if (rend <= 7350) reducao = Math.min(tabela, Math.max(0, t.reducaoA - t.reducaoB * rend));
  return { base: r2(base), tabela: r2(tabela), reducao: r2(reducao), imposto: r2(tabela - reducao) };
}

export type EntradaProprietario = {
  aluguel: number; // recebido no mes (diarias liquidas de canal + outras receitas), antes da taxa de adm
  taxaAdm: number; // paga a gestora (dedutivel na PF)
  condominio: number;
  iptu: number;
  outrasDespesas: number; // nao dedutiveis na PF (energia, internet, manutencao...)
  outrosRendimentos: number; // salario, pro-labore etc. da mesma pessoa
  deducoesLegais: number; // previdencia, dependentes, pensao
  contabilidadePJ: number; // custo mensal da empresa
};

export type Cenario = {
  id: string;
  titulo: string;
  tributos: { nome: string; valor: number }[];
  imposto: number; // mensal
  anual: number;
  aliquotaEfetiva: number; // % sobre a receita
  liquido: number; // o que sobra no bolso no mes
  avisos: string[];
};

export function simularProprietario(e: EntradaProprietario): Cenario[] {
  const despesasCaixa = e.taxaAdm + e.condominio + e.iptu + e.outrasDespesas;

  // PF: carne-leao. Excluem-se do rendimento IPTU, condominio e despesas de cobranca (taxa de adm).
  const dedutiveis = e.taxaAdm + e.condominio + e.iptu;
  const rendAluguel = Math.max(0, e.aluguel - dedutiveis);
  const comAluguel = irMensal(e.outrosRendimentos + rendAluguel, e.deducoesLegais);
  const semAluguel = irMensal(e.outrosRendimentos, e.deducoesLegais);
  const irPF = r2(comAluguel.imposto - semAluguel.imposto);
  const avisosPF: string[] = [];
  if (e.outrosRendimentos > 0) avisosPF.push("Imposto adicional que o aluguel gera somado à sua outra renda (no ajuste anual tudo é somado).");
  if (comAluguel.reducao > 0) avisosPF.push(`Inclui a redução da Lei 15.270/2025 (R$ ${comAluguel.reducao.toFixed(2).replace(".", ",")} no mês).`);
  if ((e.outrosRendimentos + rendAluguel) * 12 > 600000) avisosPF.push("Renda anual acima de R$ 600 mil: pode haver imposto mínimo na declaração (Lei 15.270/2025).");

  const pf: Cenario = {
    id: "pf",
    titulo: "Pessoa física (carnê-leão)",
    tributos: [{ nome: "IRPF", valor: irPF }],
    imposto: irPF,
    anual: r2(irPF * 12),
    aliquotaEfetiva: e.aluguel > 0 ? r2((irPF / e.aluguel) * 100) : 0,
    liquido: r2(e.aluguel - despesasCaixa - irPF),
    avisos: avisosPF,
  };

  // PJ (holding de locacao) no Lucro Presumido: tributa a receita bruta, despesas nao reduzem a base.
  const anual = e.aluguel * 12;
  const baseAnual = 0.32 * Math.min(anual, 5_000_000) + 0.352 * Math.max(0, anual - 5_000_000);
  const base = baseAnual / 12;
  const irpj = 0.15 * base + 0.1 * Math.max(0, base - 20000);
  const csll = 0.09 * base;
  const pis = 0.0065 * e.aluguel;
  const cofins = 0.03 * e.aluguel;
  const tribPJ = irpj + csll + pis + cofins;
  const lucro = e.aluguel - despesasCaixa - tribPJ - e.contabilidadePJ;
  const irrfDiv = lucro > 50000 ? 0.1 * lucro : 0;
  const avisosPJ = ["Locação de imóveis próprios não pode optar pelo Simples Nacional."];
  if (anual > 5_000_000) avisosPJ.push("Receita acima de R$ 5 mi/ano: presunção de 35,2% sobre o excedente (LC 224/2025).");
  if (irrfDiv) avisosPJ.push("Distribuição acima de R$ 50 mil/mês a uma pessoa: IRRF de 10% sobre os dividendos.");
  const impPJ = r2(tribPJ + irrfDiv);
  const pj: Cenario = {
    id: "pj",
    titulo: "Empresa no Lucro Presumido",
    tributos: [
      { nome: "IRPJ", valor: r2(irpj) },
      { nome: "CSLL", valor: r2(csll) },
      { nome: "PIS", valor: r2(pis) },
      { nome: "COFINS", valor: r2(cofins) },
      ...(irrfDiv ? [{ nome: "IRRF dividendos", valor: r2(irrfDiv) }] : []),
    ],
    imposto: impPJ,
    anual: r2(impPJ * 12),
    aliquotaEfetiva: e.aluguel > 0 ? r2((impPJ / e.aluguel) * 100) : 0,
    liquido: r2(lucro - irrfDiv),
    avisos: [...avisosPJ, `Considera R$ ${e.contabilidadePJ.toFixed(0)} por mês de contabilidade.`],
  };
  return [pf, pj];
}

export const SIMPLES = {
  III: [
    { ate: 180000, aliq: 0.06, deduzir: 0 },
    { ate: 360000, aliq: 0.112, deduzir: 9360 },
    { ate: 720000, aliq: 0.135, deduzir: 17640 },
    { ate: 1800000, aliq: 0.16, deduzir: 35640 },
    { ate: 3600000, aliq: 0.21, deduzir: 125640 },
    { ate: 4800000, aliq: 0.33, deduzir: 648000 },
  ],
  V: [
    { ate: 180000, aliq: 0.155, deduzir: 0 },
    { ate: 360000, aliq: 0.18, deduzir: 4500 },
    { ate: 720000, aliq: 0.195, deduzir: 9900 },
    { ate: 1800000, aliq: 0.205, deduzir: 17100 },
    { ate: 3600000, aliq: 0.23, deduzir: 62100 },
    { ate: 4800000, aliq: 0.305, deduzir: 540000 },
  ],
} as const;

/** Aliquota efetiva do Simples para a receita dos ultimos 12 meses (RBT12). null se acima do limite. */
export function aliquotaSimples(anexo: keyof typeof SIMPLES, rbt12: number): number | null {
  if (rbt12 <= 0) return SIMPLES[anexo][0]!.aliq;
  const f = SIMPLES[anexo].find((x) => rbt12 <= x.ate);
  if (!f) return null;
  return (rbt12 * f.aliq - f.deduzir) / rbt12;
}

export type EntradaGestora = {
  receita: number; // taxa de administracao + limpeza cobrada + outras receitas da gestora
  folha: number; // salarios + pro-labore no mes (para o fator R)
  despesas: number; // custos da operacao (limpeza, despesas da gestora)
  issPct: number; // aliquota de ISS do municipio (Lucro Presumido)
};

export function simularGestora(e: EntradaGestora): Cenario[] {
  const rbt12 = e.receita * 12;
  const fatorR = rbt12 > 0 ? (e.folha * 12) / rbt12 : 0;
  const anexo: keyof typeof SIMPLES = fatorR >= 0.28 ? "III" : "V";
  const aliq = aliquotaSimples(anexo, rbt12);
  const cenarios: Cenario[] = [];
  if (aliq != null) {
    const das = r2(e.receita * aliq);
    const avisos = [`Fator R de ${(fatorR * 100).toFixed(1).replace(".", ",")}%: ${anexo === "III" ? "Anexo III (folha ≥ 28% da receita)" : "Anexo V (folha abaixo de 28% da receita)"}.`, "O DAS já inclui ISS e o INSS patronal."];
    if (anexo === "V") {
      const folhaMin = (0.28 * rbt12) / 12;
      avisos.push(`Com folha + pró-labore a partir de R$ ${folhaMin.toFixed(0)} por mês, cairia no Anexo III.`);
    }
    if (rbt12 > 3_600_000) avisos.push("Acima de R$ 3,6 mi/ano o ISS sai do DAS e é pago à parte ao município.");
    cenarios.push({
      id: "simples",
      titulo: `Simples Nacional (Anexo ${anexo})`,
      tributos: [{ nome: "DAS", valor: das }],
      imposto: das,
      anual: r2(das * 12),
      aliquotaEfetiva: r2(aliq * 100),
      liquido: r2(e.receita - e.despesas - e.folha - das),
      avisos,
    });
  }
  const anual = e.receita * 12;
  const base = (0.32 * Math.min(anual, 5_000_000) + 0.352 * Math.max(0, anual - 5_000_000)) / 12;
  const irpj = 0.15 * base + 0.1 * Math.max(0, base - 20000);
  const csll = 0.09 * base;
  const pis = 0.0065 * e.receita;
  const cofins = 0.03 * e.receita;
  const iss = (e.issPct / 100) * e.receita;
  const inss = 0.2 * e.folha;
  const total = r2(irpj + csll + pis + cofins + iss + inss);
  cenarios.push({
    id: "presumido",
    titulo: "Lucro Presumido",
    tributos: [
      { nome: "IRPJ", valor: r2(irpj) },
      { nome: "CSLL", valor: r2(csll) },
      { nome: "PIS", valor: r2(pis) },
      { nome: "COFINS", valor: r2(cofins) },
      { nome: `ISS (${String(e.issPct).replace(".", ",")}%)`, valor: r2(iss) },
      { nome: "INSS patronal (20% da folha)", valor: r2(inss) },
    ],
    imposto: total,
    anual: r2(total * 12),
    aliquotaEfetiva: e.receita > 0 ? r2((total / e.receita) * 100) : 0,
    liquido: r2(e.receita - e.despesas - e.folha - total),
    avisos: anual > 5_000_000 ? ["Receita acima de R$ 5 mi/ano: presunção de 35,2% sobre o excedente (LC 224/2025)."] : [],
  });
  if (aliq == null) cenarios[0]!.avisos.unshift("Receita acima de R$ 4,8 mi/ano: fora do Simples Nacional.");
  return cenarios;
}

/** Alertas da reforma tributaria (IBS/CBS) conforme o perfil. */
export function alertasReforma(perfil: "proprietario" | "gestora", receitaMensal: number, imoveis: number): string[] {
  const a = [
    "2026 é ano de teste da CBS (0,9%) e do IBS (0,1%): basta informar nas notas e obrigações, sem pagamento efetivo.",
    "Em 2027 a CBS passa a valer de fato e substitui PIS e COFINS; o IBS sobe aos poucos até 2033.",
    "A LC 214/2025 equipara a locação por temporada de até 90 dias a serviço de hospedagem.",
  ];
  if (perfil === "proprietario") {
    a.push(
      receitaMensal * 12 > 240000 && imoveis > 3
        ? "Atenção: com receita de aluguel acima de R$ 240 mil/ano e mais de 3 imóveis, a pessoa física passa a ser contribuinte de IBS/CBS."
        : "Pessoa física só vira contribuinte de IBS/CBS com receita de aluguel acima de R$ 240 mil/ano e mais de 3 imóveis.",
    );
  }
  return a;
}


/** Medias mensais dos ultimos meses para preencher o simulador. `meses` = ["AAAA-MM", ...]. */
export function mediasDoPeriodo(meses: string[], imoveis: Imovel[], reservas: Reserva[], lancamentos: Lancamento[], comissao: Record<string, number>) {
  const ids = new Set(imoveis.map((i) => i.id));
  const lanc = lancamentos.filter((l) => l.listing_id && ids.has(l.listing_id));
  const soma = { aluguel: 0, taxaAdm: 0, condominio: 0, iptu: 0, outrasDespesas: 0, receitaGestora: 0, despesasGestora: 0 };
  for (const m of meses) {
    const t = calcular(m, imoveis, reservas, lanc, comissao).total;
    soma.aluguel += t.diarias - t.comissaoDiarias + t.outrasReceitasProp;
    soma.taxaAdm += t.taxaAdm;
    soma.outrasDespesas += t.despesasProp;
    soma.receitaGestora += t.taxaAdm + t.limpezaCobrada - t.comissaoLimpeza + t.outrasReceitasGestora;
    soma.despesasGestora += t.custoLimpeza + t.despesasGestora;
  }
  const doPeriodo = new Set(meses);
  for (const l of lanc) {
    if (l.tipo !== "despesa" || l.quem_paga !== "proprietario" || !doPeriodo.has(l.data.slice(0, 7))) continue;
    if (l.categoria === "Condomínio") soma.condominio += l.valor;
    else if (l.categoria === "IPTU") soma.iptu += l.valor;
  }
  soma.outrasDespesas -= soma.condominio + soma.iptu;
  const n = meses.length || 1;
  return Object.fromEntries(Object.entries(soma).map(([k, v]) => [k, r2(Math.max(0, v) / n)])) as typeof soma;
}
