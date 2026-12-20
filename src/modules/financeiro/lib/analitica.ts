// Indicadores de desempenho do aluguel por temporada (puro, sem banco).
// Base "noites": cada noite conta na data em que acontece; limpeza e extras na data de entrada.
// Base "saida": a reserva inteira conta na data de saida (como os relatorios por check-out).

export type ImovelA = { id: string; name: string; taxa_limpeza: number; taxa_adm_pct: number; active: boolean };
export type ReservaA = { id: string; listing_id: string; channel: string; check_in: string; check_out: string; total: number | null; status: string; created_at: string };
export type ExtraA = { booking_id: string; preco: number };
export type Base = "noites" | "saida";

export type Indicadores = {
  receita: number;
  diarias: number;
  limpeza: number;
  extras: number;
  comissaoCanal: number;
  taxaAdm: number;
  noites: number;
  noitesDisponiveis: number;
  ocupacao: number; // 0-100
  diariaMedia: number;
  revpar: number;
  reservas: number;
  estadiaMedia: number;
  antecedenciaMedia: number;
  cancelamentos: number;
  taxaCancelamento: number; // 0-100
};

export type Ponto = { chave: string; rotulo: string; receita: number; taxaAdm: number; noites: number };
export type LinhaImovel = { id: string; nome: string; receita: number; diarias: number; noites: number; ocupacao: number; diariaMedia: number; revpar: number; taxaAdm: number; reservas: number };
export type Fatia = { chave: string; valor: number };

const DAY = 86_400_000;
const t = (k: string) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const k = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (d: string, n: number) => k(t(d) + n * DAY);
export const diasEntre = (a: string, b: string) => Math.round((t(b) - t(a)) / DAY);
const r2 = (n: number) => Math.round(n * 100) / 100;

export type Granularidade = "dia" | "semana" | "mes";
export function granularidade(de: string, ate: string): Granularidade {
  const d = diasEntre(de, ate);
  return d <= 45 ? "dia" : d <= 200 ? "semana" : "mes";
}

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function balde(d: string, g: Granularidade): { chave: string; rotulo: string } {
  if (g === "dia") return { chave: d, rotulo: `${d.slice(8, 10)}/${d.slice(5, 7)}` };
  if (g === "mes") return { chave: d.slice(0, 7), rotulo: `${MES[+d.slice(5, 7) - 1]}/${d.slice(2, 4)}` };
  const dow = (new Date(t(d)).getUTCDay() + 6) % 7; // segunda = 0
  const seg = somarDias(d, -dow);
  return { chave: seg, rotulo: `${seg.slice(8, 10)}/${seg.slice(5, 7)}` };
}

/** Periodo anterior de mesmo tamanho. */
export function periodoAnterior(de: string, ate: string): { de: string; ate: string } {
  const n = diasEntre(de, ate);
  return { de: somarDias(de, -n), ate: de };
}

export function analisar(
  de: string,
  ate: string, // exclusivo
  base: Base,
  imoveis: ImovelA[],
  reservas: ReservaA[],
  extras: ExtraA[],
  comissao: Record<string, number>,
) {
  const g = granularidade(de, ate);
  const dias = Math.max(0, diasEntre(de, ate));
  const im = new Map(imoveis.map((i) => [i.id, i]));
  const extrasPor = new Map<string, number>();
  for (const e of extras) extrasPor.set(e.booking_id, (extrasPor.get(e.booking_id) ?? 0) + Number(e.preco || 0));

  const serie = new Map<string, Ponto>();
  for (let d = de; d < ate; d = somarDias(d, 1)) {
    const b = balde(d, g);
    if (!serie.has(b.chave)) serie.set(b.chave, { ...b, receita: 0, taxaAdm: 0, noites: 0 });
  }
  const porImovel = new Map<string, LinhaImovel>();
  const linha = (i: ImovelA) => {
    let l = porImovel.get(i.id);
    if (!l) porImovel.set(i.id, (l = { id: i.id, nome: i.name, receita: 0, diarias: 0, noites: 0, ocupacao: 0, diariaMedia: 0, revpar: 0, taxaAdm: 0, reservas: 0 }));
    return l;
  };
  const canais = new Map<string, number>();
  const tot = { diarias: 0, limpeza: 0, extras: 0, comissaoCanal: 0, taxaAdm: 0, noites: 0, reservas: 0, somaEstadia: 0, somaAntecedencia: 0, cancelamentos: 0 };

  const somar = (data: string, i: ImovelA, canal: string, diarias: number, limpeza: number, extra: number, noites: number) => {
    const pct = (comissao[canal] ?? 0) / 100;
    const comDiarias = diarias * pct;
    const adm = (diarias - comDiarias) * ((Number(i.taxa_adm_pct) || 0) / 100);
    const receita = diarias + limpeza + extra;
    tot.diarias += diarias;
    tot.limpeza += limpeza;
    tot.extras += extra;
    tot.comissaoCanal += comDiarias + limpeza * pct;
    tot.taxaAdm += adm;
    tot.noites += noites;
    const p = serie.get(balde(data, g).chave);
    if (p) {
      p.receita += receita;
      p.taxaAdm += adm;
      p.noites += noites;
    }
    const l = linha(i);
    l.receita += receita;
    l.diarias += diarias;
    l.noites += noites;
    l.taxaAdm += adm;
    canais.set(canal, (canais.get(canal) ?? 0) + receita);
  };

  for (const r of reservas) {
    const i = im.get(r.listing_id);
    if (!i) continue;
    const total = diasEntre(r.check_in, r.check_out);
    if (total <= 0) continue;
    if (r.status === "cancelada") {
      if (r.check_in >= de && r.check_in < ate) tot.cancelamentos++;
      continue;
    }
    if (r.status !== "confirmada") continue;
    const valor = Number(r.total ?? 0);
    const limpeza = Math.min(valor, Number(i.taxa_limpeza) || 0);
    const porNoite = (valor - limpeza) / total;
    const extra = extrasPor.get(r.id) ?? 0;
    const conta = base === "saida" ? r.check_out >= de && r.check_out < ate : r.check_in >= de && r.check_in < ate;
    if (conta) {
      tot.reservas++;
      tot.somaEstadia += total;
      tot.somaAntecedencia += Math.max(0, diasEntre(r.created_at.slice(0, 10), r.check_in));
      linha(i).reservas++;
    }
    if (base === "saida") {
      if (conta) somar(r.check_out, i, r.channel, valor - limpeza, limpeza, extra, total);
      continue;
    }
    const ini = r.check_in > de ? r.check_in : de;
    const fim = r.check_out < ate ? r.check_out : ate;
    for (let d = ini; d < fim; d = somarDias(d, 1)) somar(d, i, r.channel, porNoite, 0, 0, 1);
    if (r.check_in >= de && r.check_in < ate && (limpeza || extra)) somar(r.check_in, i, r.channel, 0, limpeza, extra, 0);
  }

  const considerados = imoveis.filter((i) => i.active || porImovel.has(i.id));
  const noitesDisponiveis = dias * considerados.length;
  for (const i of considerados) linha(i);
  const linhas = [...porImovel.values()]
    .map((l) => ({
      ...l,
      receita: r2(l.receita),
      diarias: r2(l.diarias),
      taxaAdm: r2(l.taxaAdm),
      ocupacao: dias ? Math.min(100, (l.noites / dias) * 100) : 0,
      diariaMedia: l.noites ? r2(l.diarias / l.noites) : 0,
      revpar: dias ? r2(l.diarias / dias) : 0,
    }))
    .sort((a, b) => b.receita - a.receita);

  const receita = tot.diarias + tot.limpeza + tot.extras;
  const indicadores: Indicadores = {
    receita: r2(receita),
    diarias: r2(tot.diarias),
    limpeza: r2(tot.limpeza),
    extras: r2(tot.extras),
    comissaoCanal: r2(tot.comissaoCanal),
    taxaAdm: r2(tot.taxaAdm),
    noites: tot.noites,
    noitesDisponiveis,
    ocupacao: noitesDisponiveis ? Math.min(100, (tot.noites / noitesDisponiveis) * 100) : 0,
    diariaMedia: tot.noites ? r2(tot.diarias / tot.noites) : 0,
    revpar: noitesDisponiveis ? r2(tot.diarias / noitesDisponiveis) : 0,
    reservas: tot.reservas,
    estadiaMedia: tot.reservas ? tot.somaEstadia / tot.reservas : 0,
    antecedenciaMedia: tot.reservas ? tot.somaAntecedencia / tot.reservas : 0,
    cancelamentos: tot.cancelamentos,
    taxaCancelamento: tot.reservas + tot.cancelamentos ? (tot.cancelamentos / (tot.reservas + tot.cancelamentos)) * 100 : 0,
  };

  return {
    granularidade: g,
    indicadores,
    serie: [...serie.values()].map((p) => ({ ...p, receita: r2(p.receita), taxaAdm: r2(p.taxaAdm) })),
    porImovel: linhas,
    porCanal: [...canais.entries()].map(([chave, valor]) => ({ chave, valor: r2(valor) })).filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor),
    porItem: [
      { chave: "Diárias", valor: r2(tot.diarias) },
      { chave: "Limpeza", valor: r2(tot.limpeza) },
      { chave: "Extras", valor: r2(tot.extras) },
    ].filter((f) => f.valor > 0),
  };
}

/** Variacao percentual entre dois valores (null quando nao ha base). */
export function variacao(atual: number, anterior: number): number | null {
  if (!anterior) return null;
  return ((atual - anterior) / Math.abs(anterior)) * 100;
}

export type Preset = { id: string; rotulo: string; de: string; ate: string };
export function presets(hoje: string): Preset[] {
  const amanha = somarDias(hoje, 1);
  const y = hoje.slice(0, 4);
  const m = +hoje.slice(5, 7);
  const iniMes = `${hoje.slice(0, 7)}-01`;
  const proxMes = m === 12 ? `${+y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const mesAnt = m === 1 ? `${+y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
  const doisMeses = m >= 11 ? `${+y + 1}-${String(m - 10).padStart(2, "0")}-01` : `${y}-${String(m + 2).padStart(2, "0")}-01`;
  const iniTri = `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
  return [
    { id: "7d", rotulo: "Últimos 7 dias", de: somarDias(hoje, -7), ate: hoje },
    { id: "30d", rotulo: "Últimos 30 dias", de: somarDias(hoje, -30), ate: hoje },
    { id: "mes", rotulo: "Este mês", de: iniMes, ate: proxMes },
    { id: "mes_ant", rotulo: "Mês passado", de: mesAnt, ate: iniMes },
    { id: "mtd", rotulo: "Mês até hoje", de: iniMes, ate: amanha },
    { id: "qtd", rotulo: "Trimestre até hoje", de: iniTri, ate: amanha },
    { id: "ytd", rotulo: "Ano até hoje", de: `${y}-01-01`, ate: amanha },
    { id: "12m", rotulo: "Últimos 12 meses", de: somarDias(hoje, -365), ate: hoje },
    { id: "prox_mes", rotulo: "Próximo mês (reservado)", de: proxMes, ate: doisMeses },
    { id: "prox90", rotulo: "Próximos 90 dias (reservado)", de: hoje, ate: somarDias(hoje, 90) },
  ];
}
