// Calculo do resultado mensal de aluguel por temporada (puro, sem banco).
// Competencia: diarias rateadas pelas noites de cada mes; taxa e custo de limpeza no mes da entrada.

export type Imovel = {
  id: string;
  name: string;
  proprietario: string | null;
  taxa_limpeza: number;
  custo_limpeza: number;
  taxa_adm_pct: number;
};

export type Reserva = {
  id: string;
  listing_id: string;
  channel: string;
  check_in: string;
  check_out: string;
  total: number | null;
  status: string;
};

export type Lancamento = {
  id: string;
  listing_id: string | null;
  data: string;
  tipo: "receita" | "despesa";
  categoria: string;
  descricao: string | null;
  valor: number;
  quem_paga: "proprietario" | "gestora";
};

export type Linha = {
  imovelId: string | null;
  nome: string;
  noites: number;
  estadias: number;
  diarias: number; // bruto das diarias no mes (sem limpeza)
  limpezaCobrada: number;
  comissaoCanal: number; // sobre diarias + limpeza
  comissaoDiarias: number;
  comissaoLimpeza: number;
  taxaAdm: number; // receita da gestora, descontada do proprietario
  custoLimpeza: number;
  outrasReceitasProp: number;
  outrasReceitasGestora: number;
  despesasProp: number;
  despesasGestora: number;
  semValor: number; // reservas sem valor informado
  repasse: number; // resultado do proprietario
  resultadoGestora: number;
  receitaBruta: number;
};

const DAY = 86_400_000;
const t = (k: string) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const noitesEntre = (a: string, b: string) => Math.max(0, Math.round((t(b) - t(a)) / DAY));
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Primeiro dia do mes e primeiro dia do mes seguinte ("AAAA-MM-01"). */
export function limitesDoMes(mes: string): { inicio: string; fim: string; dias: number } {
  const y = +mes.slice(0, 4);
  const m = +mes.slice(5, 7);
  const inicio = `${mes.slice(0, 7)}-01`;
  const prox = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { inicio, fim: prox, dias: noitesEntre(inicio, prox) };
}

export function calcular(
  mes: string,
  imoveis: Imovel[],
  reservas: Reserva[],
  lancamentos: Lancamento[],
  comissao: Record<string, number>,
): { linhas: Linha[]; total: Linha; noitesDisponiveis: number } {
  const { inicio, fim, dias } = limitesDoMes(mes);
  const vazia = (imovelId: string | null, nome: string): Linha => ({
    imovelId, nome, noites: 0, estadias: 0, diarias: 0, limpezaCobrada: 0, comissaoCanal: 0, comissaoDiarias: 0,
    comissaoLimpeza: 0, taxaAdm: 0, custoLimpeza: 0, outrasReceitasProp: 0, outrasReceitasGestora: 0, despesasProp: 0,
    despesasGestora: 0, semValor: 0, repasse: 0, resultadoGestora: 0, receitaBruta: 0,
  });
  const porImovel = new Map<string, Linha>(imoveis.map((i) => [i.id, vazia(i.id, i.name)]));
  const geral = vazia(null, "Sem imóvel");
  const dados = new Map(imoveis.map((i) => [i.id, i]));

  for (const r of reservas) {
    if (r.status !== "confirmada") continue;
    const im = dados.get(r.listing_id);
    const l = porImovel.get(r.listing_id);
    if (!im || !l) continue;
    const total = noitesEntre(r.check_in, r.check_out);
    if (!total) continue;
    const de = r.check_in > inicio ? r.check_in : inicio;
    const ate = r.check_out < fim ? r.check_out : fim;
    const noites = noitesEntre(de, ate);
    const entraNoMes = r.check_in >= inicio && r.check_in < fim;
    if (!noites && !entraNoMes) continue;
    if (r.total == null) l.semValor++;
    const valor = Number(r.total ?? 0);
    const limpeza = Math.min(valor, Number(im.taxa_limpeza) || 0);
    const diarias = ((valor - limpeza) * noites) / total;
    const pct = (comissao[r.channel] ?? 0) / 100;
    l.noites += noites;
    l.diarias += diarias;
    l.comissaoDiarias += diarias * pct;
    if (entraNoMes) {
      l.estadias++;
      l.limpezaCobrada += limpeza;
      l.comissaoLimpeza += limpeza * pct;
      l.custoLimpeza += Number(im.custo_limpeza) || 0;
    }
  }

  for (const x of lancamentos) {
    if (x.data < inicio || x.data >= fim) continue;
    const l = (x.listing_id && porImovel.get(x.listing_id)) || geral;
    const v = Number(x.valor) || 0;
    if (x.tipo === "receita") {
      if (x.quem_paga === "gestora") l.outrasReceitasGestora += v;
      else l.outrasReceitasProp += v;
    } else if (x.quem_paga === "gestora") l.despesasGestora += v;
    else l.despesasProp += v;
  }

  const fechar = (l: Linha, pctAdm: number) => {
    l.comissaoCanal = l.comissaoDiarias + l.comissaoLimpeza;
    l.taxaAdm = (l.diarias - l.comissaoDiarias + l.outrasReceitasProp) * pctAdm;
    l.receitaBruta = l.diarias + l.limpezaCobrada + l.outrasReceitasProp + l.outrasReceitasGestora;
    l.repasse = l.diarias - l.comissaoDiarias + l.outrasReceitasProp - l.taxaAdm - l.despesasProp;
    l.resultadoGestora = l.taxaAdm + l.limpezaCobrada - l.comissaoLimpeza - l.custoLimpeza + l.outrasReceitasGestora - l.despesasGestora;
    for (const k of Object.keys(l) as (keyof Linha)[]) {
      const v = l[k];
      if (typeof v === "number" && k !== "noites" && k !== "estadias" && k !== "semValor") (l[k] as number) = r2(v);
    }
    return l;
  };

  const linhas = imoveis.map((i) => fechar(porImovel.get(i.id)!, (Number(i.taxa_adm_pct) || 0) / 100));
  // lancamentos sem imovel: nao ha taxa de administracao sobre eles
  if (geral.outrasReceitasProp || geral.outrasReceitasGestora || geral.despesasProp || geral.despesasGestora) linhas.push(fechar(geral, 0));

  const total = vazia(null, "Total");
  for (const l of linhas)
    for (const k of Object.keys(total) as (keyof Linha)[])
      if (typeof total[k] === "number") (total[k] as number) = r2((total[k] as number) + (l[k] as number));
  return { linhas, total, noitesDisponiveis: dias * imoveis.length };
}

export const CATEGORIAS_RECEITA = [
  "Reserva direta (fora dos canais)",
  "Taxa extra (pet, early check-in, late check-out)",
  "Multa ou cancelamento",
  "Danos cobrados do hóspede",
  "Outras receitas",
];

export const CATEGORIAS_DESPESA = [
  "Condomínio",
  "IPTU",
  "Energia elétrica",
  "Água e esgoto",
  "Gás",
  "Internet e TV",
  "Manutenção e reparos",
  "Enxoval e lavanderia",
  "Amenities e reposição",
  "Limpeza extra",
  "Seguro",
  "Impostos (ISS, Simples)",
  "Software e assinaturas",
  "Fotos e anúncios",
  "Comissão de captação",
  "Outras despesas",
];

export const CANAIS_PADRAO: Record<string, number> = { direto: 0, airbnb: 3, booking: 15, expedia: 18, decolar: 15, outro: 0 };
