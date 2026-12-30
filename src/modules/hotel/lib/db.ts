// Acesso ao banco do modulo Hotel (RLS isola por cliente atual).
import { sb } from "@/lib/access";
import { CONFIG_PADRAO, montarVinculos, planejarImportacao, type ReservaCanal, type CafeRegistro, type ConfigHotel, type Consumo, type Governanca, type Hospedagem, type Item, type Leito, type Quarto } from "./hotel";

function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(traduzir(r.error.message));
  return (r.data ?? ([] as unknown)) as T;
}

export function traduzir(msg: string): string {
  if (msg.includes("htl_hospedagens_sem_sobreposicao")) return "Essa cama ou quarto já está ocupado nessas datas.";
  if (msg.includes("htl_hospedagens_datas")) return "A saída precisa ser depois da entrada.";
  if (msg.includes("violates foreign key") && msg.includes("htl_hospedagens")) return "Há hospedagens ligadas a este quarto ou cama. Desative em vez de apagar.";
  return msg;
}

const num = <T extends Record<string, unknown>>(o: T, ks: (keyof T)[]): T => {
  const c = { ...o };
  for (const k of ks) (c as Record<string, unknown>)[k as string] = Number(o[k] ?? 0);
  return c;
};

export async function carregarEstrutura() {
  const [q, l, c, i] = await Promise.all([
    sb.from("htl_quartos").select("*").order("ordem").order("nome"),
    sb.from("htl_leitos").select("*").order("ordem"),
    sb.from("htl_config").select("*").maybeSingle(),
    sb.from("htl_itens").select("*").order("categoria").order("nome"),
  ]);
  return {
    quartos: ok<Quarto[]>(q).map((x) => num(x, ["diaria", "capacidade"])),
    leitos: ok<Leito[]>(l),
    config: { ...CONFIG_PADRAO, ...((c.data ?? {}) as Partial<ConfigHotel>), cafe_preco_avulso: Number(c.data?.cafe_preco_avulso ?? 0) } as ConfigHotel,
    itens: ok<Item[]>(i).map((x) => num(x, ["preco"])),
  };
}

/** Hospedagens que tocam o periodo [de, ate]. */
export async function carregarHospedagens(de: string, ate: string): Promise<Hospedagem[]> {
  const r = await sb.from("htl_hospedagens").select("*").lte("entrada", ate).gte("saida", de).order("entrada");
  return ok<Hospedagem[]>(r).map((x) => num(x, ["diaria", "pessoas"]));
}

export async function salvarHospedagem(h: Partial<Hospedagem>) {
  const payload = {
    quarto_id: h.quarto_id, leito_id: h.leito_id || null, hospede: h.hospede?.trim(), documento: h.documento || null,
    telefone: h.telefone || null, email: h.email || null, pessoas: h.pessoas ?? 1, entrada: h.entrada, saida: h.saida,
    canal: h.canal ?? "balcao", status: h.status ?? "reservada", cafe_incluso: h.cafe_incluso ?? true, diaria: h.diaria ?? 0,
    observacoes: h.observacoes || null,
  };
  const r = h.id ? await sb.from("htl_hospedagens").update(payload).eq("id", h.id).select("id").single() : await sb.from("htl_hospedagens").insert(payload).select("id").single();
  return ok<{ id: string }>(r).id;
}

export async function mudarStatus(id: string, status: Hospedagem["status"], extra: Partial<Hospedagem> = {}) {
  const agora = new Date().toISOString();
  const patch: Record<string, unknown> = { status, ...extra };
  if (status === "hospedado") patch["checkin_em"] = agora;
  if (status === "finalizada") patch["checkout_em"] = agora;
  ok(await sb.from("htl_hospedagens").update(patch).eq("id", id));
}

export async function carregarConsumos(ids: string[]): Promise<Consumo[]> {
  if (!ids.length) return [];
  // em lotes: muitos ids numa so URL passam do limite do servidor
  const lotes: string[][] = [];
  for (let i = 0; i < ids.length; i += 80) lotes.push(ids.slice(i, i + 80));
  const rs = await Promise.all(lotes.map((l) => sb.from("htl_consumos").select("*").in("hospedagem_id", l)));
  return rs.flatMap((r) => ok<Consumo[]>(r)).map((x) => num(x, ["quantidade", "valor_unit"])).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function lancarConsumo(c: Omit<Consumo, "id" | "created_at" | "lancado_por">) {
  ok(await sb.from("htl_consumos").insert(c));
}

export async function apagarConsumo(id: string) {
  ok(await sb.from("htl_consumos").delete().eq("id", id));
}

export async function carregarCafe(data: string): Promise<CafeRegistro[]> {
  return ok<CafeRegistro[]>(await sb.from("htl_cafe").select("*").eq("data", data));
}

export async function marcarCafe(hospedagemId: string, data: string, pessoas: number, avulso: boolean) {
  ok(await sb.from("htl_cafe").upsert({ hospedagem_id: hospedagemId, data, pessoas, avulso }, { onConflict: "hospedagem_id,data" }));
}

export async function desmarcarCafe(hospedagemId: string, data: string) {
  ok(await sb.from("htl_cafe").delete().eq("hospedagem_id", hospedagemId).eq("data", data));
}

export async function carregarGovernanca(data: string): Promise<Governanca[]> {
  return ok<Governanca[]>(await sb.from("htl_governanca").select("*").eq("data", data));
}

export async function salvarGovernanca(g: Pick<Governanca, "quarto_id" | "data" | "tipo" | "status"> & Partial<Governanca>) {
  ok(await sb.from("htl_governanca").upsert({ quarto_id: g.quarto_id, data: g.data, tipo: g.tipo, status: g.status, responsavel: g.responsavel ?? null, observacao: g.observacao ?? null, atualizado_em: new Date().toISOString() }, { onConflict: "quarto_id,data" }));
}

export async function salvarQuarto(q: Partial<Quarto>) {
  const payload = { nome: q.nome?.trim(), tipo: q.tipo ?? "privativo", andar: q.andar || null, capacidade: q.capacidade ?? 2, diaria: q.diaria ?? 0, cafe_incluso: q.cafe_incluso ?? true, descricao: q.descricao || null, ativo: q.ativo ?? true, ordem: q.ordem ?? 0 };
  const r = q.id ? await sb.from("htl_quartos").update(payload).eq("id", q.id).select("id").single() : await sb.from("htl_quartos").insert(payload).select("id").single();
  return ok<{ id: string }>(r).id;
}

/** Ajusta a quantidade de leitos de um dormitorio (cria "Cama N" ou desativa as ultimas). */
export async function ajustarLeitos(quartoId: string, qtd: number, atuais: Leito[]) {
  const doQuarto = atuais.filter((l) => l.quarto_id === quartoId).sort((a, b) => a.ordem - b.ordem);
  const ativos = doQuarto.filter((l) => l.ativo);
  if (qtd > ativos.length) {
    const reativar = doQuarto.filter((l) => !l.ativo).slice(0, qtd - ativos.length);
    for (const l of reativar) ok(await sb.from("htl_leitos").update({ ativo: true }).eq("id", l.id));
    const faltam = qtd - ativos.length - reativar.length;
    const base = doQuarto.length;
    if (faltam > 0) ok(await sb.from("htl_leitos").insert(Array.from({ length: faltam }, (_, i) => ({ quarto_id: quartoId, nome: `Cama ${base + i + 1}`, ordem: base + i + 1 }))));
  } else if (qtd < ativos.length) {
    for (const l of ativos.slice(qtd)) ok(await sb.from("htl_leitos").update({ ativo: false }).eq("id", l.id));
  }
}

export async function salvarItem(i: Partial<Item>) {
  const payload = { nome: i.nome?.trim(), categoria: i.categoria ?? "outros", preco: i.preco ?? 0, ativo: i.ativo ?? true };
  ok(i.id ? await sb.from("htl_itens").update(payload).eq("id", i.id) : await sb.from("htl_itens").insert(payload));
}

export async function salvarConfig(c: ConfigHotel) {
  ok(await sb.from("htl_config").upsert({ ...c, atualizado_em: new Date().toISOString() }));
}

// ---------------------------------------------------------------------------------------------------
// Canais: anuncios do channel manager ligados a quartos/camas e importacao das reservas
// ---------------------------------------------------------------------------------------------------

export type Anuncio = { id: string; name: string; short_name: string | null; active: boolean; channex_room_type_id: string | null };

export async function carregarAnuncios(): Promise<Anuncio[]> {
  const r = await sb.from("ch_listings").select("id, name, short_name, active, channex_room_type_id").order("sort_order").order("name");
  return ok<Anuncio[]>(r);
}

/** Liga (ou desliga, com null) um anuncio a um quarto privativo ou a uma cama de dormitorio. */
export async function vincularAnuncio(alvo: "quarto" | "leito", id: string, listingId: string | null) {
  const tabela = alvo === "quarto" ? "htl_quartos" : "htl_leitos";
  if (listingId) {
    // um anuncio vale para uma unica unidade: solta de onde estiver antes
    ok(await sb.from("htl_quartos").update({ listing_id: null }).eq("listing_id", listingId));
    ok(await sb.from("htl_leitos").update({ listing_id: null }).eq("listing_id", listingId));
  }
  ok(await sb.from(tabela).update({ listing_id: listingId }).eq("id", id));
}

export type ResultadoImportacao = { criadas: number; atualizadas: number; conflitos: string[]; semVinculo: number; vinculos: number };

/**
 * Traz para o hotel as reservas dos canais dos anuncios vinculados (de `desde` em diante; padrao:
 * 30 dias atras). Reservas novas viram hospedagens; mudancas de data e cancelamentos sao aplicados
 * enquanto a hospedagem ainda estiver so reservada.
 */
export async function importarReservasCanais(hoje: string, desde?: string): Promise<ResultadoImportacao> {
  const [q, l, a] = await Promise.all([
    sb.from("htl_quartos").select("*"),
    sb.from("htl_leitos").select("*"),
    sb.from("ch_listings").select("id, pai_id"),
  ]);
  const todosQuartos = ok<Quarto[]>(q).map((x) => num(x, ["diaria", "capacidade"]));
  const vinculos = montarVinculos(todosQuartos, ok<Leito[]>(l), ok<{ id: string; pai_id: string | null }[]>(a));
  if (!vinculos.size) return { criadas: 0, atualizadas: 0, conflitos: [], semVinculo: 0, vinculos: 0 };

  const inicio = desde ?? new Date(Date.parse(hoje + "T12:00:00Z") - 30 * 864e5).toISOString().slice(0, 10);
  const rb = await sb.from("ch_bookings")
    .select("id, listing_id, guest_name, guests, phone, channel, check_in, check_out, total, status, notes")
    .in("listing_id", [...vinculos.keys()]).gte("check_out", inicio).order("check_in").limit(5000);
  const reservas = ok<ReservaCanal[]>(rb).map((x) => ({ ...x, total: x.total == null ? null : Number(x.total) }));
  if (!reservas.length) return { criadas: 0, atualizadas: 0, conflitos: [], semVinculo: 0, vinculos: vinculos.size };

  const existentes: Hospedagem[] = [];
  const ids = reservas.map((x) => x.id);
  for (let i = 0; i < ids.length; i += 150) {
    const re = await sb.from("htl_hospedagens").select("*").in("booking_id", ids.slice(i, i + 150));
    existentes.push(...ok<Hospedagem[]>(re).map((x) => num(x, ["diaria", "pessoas"])));
  }
  const ro = await sb.from("htl_hospedagens").select("*").in("status", ["reservada", "hospedado"]).gte("saida", inicio);
  const ocupadas = ok<Hospedagem[]>(ro).map((x) => num(x, ["diaria", "pessoas"]));
  const plano = planejarImportacao(reservas, vinculos, existentes, todosQuartos, hoje, ocupadas);

  const res: ResultadoImportacao = { criadas: 0, atualizadas: 0, conflitos: [...plano.semVaga], semVinculo: plano.semVinculo, vinculos: vinculos.size };
  for (const h of plano.criar) {
    const r = await sb.from("htl_hospedagens").insert(h);
    if (r.error) res.conflitos.push(`${h.hospede} (${h.entrada.slice(8, 10)}/${h.entrada.slice(5, 7)}): ${traduzir(r.error.message)}`);
    else res.criadas++;
  }
  for (const u of plano.atualizar) {
    const r = await sb.from("htl_hospedagens").update(u.mudancas).eq("id", u.id);
    if (r.error) res.conflitos.push(traduzir(r.error.message));
    else res.atualizadas++;
  }
  return res;
}
