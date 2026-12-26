import { sb } from "@/lib/access";
import { CANAIS_PADRAO, limitesDoMes, type Imovel, type Lancamento, type Reserva } from "./calc";

export type ImovelCfg = Imovel & { active: boolean };
export type Canal = { id: string; canal: string; comissao_pct: number };

function falhou(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function carregarMes(mes: string) {
  const { inicio, fim } = limitesDoMes(mes);
  const [im, rs, lc, cn] = await Promise.all([
    sb.from("ch_listings").select("id,name,proprietario,taxa_limpeza,custo_limpeza,taxa_adm_pct,active").order("sort_order").order("name"),
    sb.from("ch_bookings").select("id,listing_id,channel,check_in,check_out,total,status").lt("check_in", fim).gte("check_out", inicio),
    sb.from("fin_lancamentos").select("*").gte("data", inicio).lt("data", fim).order("data", { ascending: false }),
    sb.from("fin_canais").select("id,canal,comissao_pct").order("canal"),
  ]);
  for (const r of [im, rs, lc, cn]) falhou(r.error);
  let canais = (cn.data ?? []) as Canal[];
  if (!canais.length) {
    const { data, error } = await sb.from("fin_canais").insert(Object.entries(CANAIS_PADRAO).map(([canal, comissao_pct]) => ({ canal, comissao_pct }))).select("id,canal,comissao_pct");
    falhou(error);
    canais = (data ?? []) as Canal[];
  }
  return {
    imoveis: ((im.data ?? []) as ImovelCfg[]).map((i) => ({ ...i, taxa_limpeza: Number(i.taxa_limpeza), custo_limpeza: Number(i.custo_limpeza), taxa_adm_pct: Number(i.taxa_adm_pct) })),
    reservas: (rs.data ?? []) as Reserva[],
    lancamentos: ((lc.data ?? []) as Lancamento[]).map((l) => ({ ...l, valor: Number(l.valor) })),
    canais: canais.map((c) => ({ ...c, comissao_pct: Number(c.comissao_pct) })),
  };
}

export async function salvarLancamento(l: Omit<Lancamento, "id"> & { id?: string }) {
  const { id, ...dados } = l;
  const q = id ? sb.from("fin_lancamentos").update(dados).eq("id", id) : sb.from("fin_lancamentos").insert(dados);
  const { error } = await q;
  falhou(error);
}

export async function apagarLancamento(id: string) {
  const { error } = await sb.from("fin_lancamentos").delete().eq("id", id);
  falhou(error);
}

export async function salvarImovel(id: string, campos: Partial<Pick<ImovelCfg, "taxa_limpeza" | "custo_limpeza" | "taxa_adm_pct" | "proprietario">>) {
  const { error } = await sb.from("ch_listings").update(campos).eq("id", id);
  falhou(error);
}

export async function salvarCanal(id: string, comissao_pct: number) {
  const { error } = await sb.from("fin_canais").update({ comissao_pct }).eq("id", id);
  falhou(error);
}

/** Dados para a Analitica: imoveis, reservas que tocam o periodo (e o anterior), extras e comissoes. */
export async function carregarAnalitica(de: string, ate: string) {
  const [im, rs, cn] = await Promise.all([
    sb.from("ch_listings").select("id,name,taxa_limpeza,taxa_adm_pct,active").order("sort_order").order("name"),
    sb.from("ch_bookings").select("id,listing_id,channel,check_in,check_out,total,status,created_at").lt("check_in", ate).gte("check_out", de),
    sb.from("fin_canais").select("canal,comissao_pct"),
  ]);
  for (const r of [im, rs, cn]) falhou(r.error);
  const reservas = (rs.data ?? []) as import("./analitica").ReservaA[];
  const ids = reservas.map((r) => r.id);
  let extras: import("./analitica").ExtraA[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const { data, error } = await sb.from("hosp_pedidos").select("booking_id,preco").in("booking_id", ids.slice(i, i + 300)).in("status", ["aceito", "pago"]);
    falhou(error);
    extras = extras.concat(((data ?? []) as { booking_id: string; preco: number }[]).map((e) => ({ ...e, preco: Number(e.preco) })));
  }
  const comissao = Object.fromEntries(((cn.data ?? []) as { canal: string; comissao_pct: number }[]).map((c) => [c.canal, Number(c.comissao_pct)]));
  for (const [c, v] of Object.entries(CANAIS_PADRAO)) if (!(c in comissao)) comissao[c] = v;
  return {
    imoveis: ((im.data ?? []) as import("./analitica").ImovelA[]).map((i) => ({ ...i, taxa_limpeza: Number(i.taxa_limpeza), taxa_adm_pct: Number(i.taxa_adm_pct) })),
    reservas: reservas.map((r) => ({ ...r, total: r.total == null ? null : Number(r.total) })),
    extras,
    comissao,
  };
}

/** Imoveis, reservas, lancamentos e comissoes de um intervalo de meses (para o simulador de impostos). */
export async function carregarPeriodo(inicio: string, fim: string) {
  const [im, rs, lc, cn] = await Promise.all([
    sb.from("ch_listings").select("id,name,proprietario,taxa_limpeza,custo_limpeza,taxa_adm_pct,active").order("sort_order").order("name"),
    sb.from("ch_bookings").select("id,listing_id,channel,check_in,check_out,total,status").lt("check_in", fim).gte("check_out", inicio),
    sb.from("fin_lancamentos").select("*").gte("data", inicio).lt("data", fim),
    sb.from("fin_canais").select("canal,comissao_pct"),
  ]);
  for (const r of [im, rs, lc, cn]) falhou(r.error);
  const comissao = Object.fromEntries(((cn.data ?? []) as { canal: string; comissao_pct: number }[]).map((c) => [c.canal, Number(c.comissao_pct)]));
  for (const [c, v] of Object.entries(CANAIS_PADRAO)) if (!(c in comissao)) comissao[c] = v;
  return {
    imoveis: ((im.data ?? []) as ImovelCfg[]).map((i) => ({ ...i, taxa_limpeza: Number(i.taxa_limpeza), custo_limpeza: Number(i.custo_limpeza), taxa_adm_pct: Number(i.taxa_adm_pct) })),
    reservas: (rs.data ?? []) as Reserva[],
    lancamentos: ((lc.data ?? []) as Lancamento[]).map((l) => ({ ...l, valor: Number(l.valor) })),
    comissao,
  };
}
