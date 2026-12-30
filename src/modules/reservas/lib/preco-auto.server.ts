// Agente de precificação automático (o "SuhPrice" da Anjo Host): todo dia, para os imóveis com o automático ligado,
// calcula preço e estadia mínima das noites livres dos próximos 180 dias, respeita o mínimo e o máximo do imóvel,
// grava no calendário e manda só o que mudou para a Channex. Somente servidor (chave de serviço).
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addDays } from "./dates";
import { aplicarAcrescimos, aplicarIa, instrucoesPrecificacao, interpretarPrecificacao, mudou, pedidoPrecificacao, sugerir, type Acrescimo, type Sugestao } from "./precificacao";
import { estadiaMinima, type RegraEstadia } from "./regras-reserva";

const db = () => supabaseAdmin as unknown as SupabaseClient;
const DIAS = 180;

type ImAuto = {
  id: string;
  name: string;
  short_name: string | null;
  base_price: number;
  min_stay: number;
  cliente_id: string | null;
  preco_auto: boolean;
  preco_auto_min: number | null;
  preco_auto_max: number | null;
  preco_auto_ia: boolean;
  channex_rate_plan_id: string | null;
  regiao?: string | null;
  comodidades?: string | null;
  max_guests?: number | null;
  unidades?: number | null;
};

function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Limita ao mínimo e máximo do imóvel. */
export function limitar(preco: number, min: number | null, max: number | null): number {
  let p = preco;
  if (min != null && min > 0 && p < min) p = min;
  if (max != null && max > 0 && p > max) p = max;
  return Math.round(p);
}

/** Roda para um cliente; devolve quantas noites mudaram. */
export async function precoAutoCliente(clienteId: string, opts: { forcarIa?: boolean } = {}) {
  const hoje = hojeSP();
  const ate = addDays(hoje, DIAS);
  const { data: ls, error } = await db()
    .from("ch_listings")
    .select("id,name,short_name,base_price,min_stay,cliente_id,preco_auto,preco_auto_min,preco_auto_max,preco_auto_ia,channex_rate_plan_id,regiao,comodidades,max_guests,unidades")
    .eq("cliente_id", clienteId)
    .eq("active", true);
  if (error) throw new Error(error.message);
  const todos = ((ls ?? []) as ImAuto[]).map((l) => ({ ...l, base_price: Number(l.base_price), preco_auto_min: l.preco_auto_min == null ? null : Number(l.preco_auto_min), preco_auto_max: l.preco_auto_max == null ? null : Number(l.preco_auto_max) }));
  const alvo = todos.filter((l) => l.preco_auto && l.base_price > 0);
  if (!alvo.length) return { imoveis: 0, noites: 0, resumo: "Nenhum imóvel com preço automático ligado." };

  const ids = alvo.map((l) => l.id);
  const [{ data: rates }, { data: bookings }, { data: regrasData }, { data: cli }] = await Promise.all([
    db().from("ch_rates").select("listing_id,date,price,min_stay,closed").in("listing_id", ids).gte("date", hoje).lte("date", ate),
    db().from("ch_bookings").select("listing_id,check_in,check_out,status,created_at,total").eq("cliente_id", clienteId).neq("status", "cancelada").lt("check_in", ate).gt("check_out", addDays(hoje, -90)),
    db().from("ch_regras_estadia").select("id,nome,imoveis,de,ate,dias_semana,min_noites,ativo").eq("cliente_id", clienteId).eq("ativo", true),
    db().from("ah_clientes").select("plano,blocos").eq("id", clienteId).maybeSingle(),
  ]);
  const tarifas = ((rates ?? []) as { listing_id: string; date: string; price: number | null; min_stay: number | null; closed: boolean }[]).map((t) => ({ ...t, price: t.price == null ? null : Number(t.price) }));
  const reservas = (bookings ?? []) as { listing_id: string; check_in: string; check_out: string; status: string; created_at: string; total: number | null }[];
  const regras = (regrasData ?? []) as RegraEstadia[];
  const imoveis = alvo.map((l) => ({ id: l.id, name: l.short_name || l.name, base_price: l.base_price, min_stay: l.min_stay, regiao: l.regiao ?? null, comodidades: l.comodidades ?? null, max_guests: l.max_guests ?? null, unidades: l.unidades ?? null }));

  let sugs: Sugestao[] = sugerir({ hoje, de: hoje, dias: DIAS, imoveis, tarifas, reservas, carteira: todos.length });

  // IA opcional (planos com IA): revisa as sugestões das próximas semanas
  let resumoIa = "";
  const comIa = alvo.some((l) => l.preco_auto_ia) || opts.forcarIa;
  const temIa = ((cli as { blocos?: string[] | null } | null)?.blocos ?? []).includes("ia");
  if (comIa && temIa) {
    try {
      const { chamarIa, provedorIa } = await import("./ia.server");
      if (provedorIa()) {
        const idsIa = new Set(alvo.filter((l) => l.preco_auto_ia || opts.forcarIa).map((l) => l.id));
        const revisar = sugs.filter((s) => idsIa.has(s.listing_id) && s.date <= addDays(hoje, 60));
        let noites = 0;
        let receita = 0;
        for (const r of reservas) {
          if (r.check_in >= hoje || r.total == null) continue;
          const n = Math.round((Date.parse(r.check_out) - Date.parse(r.check_in)) / 86_400_000);
          if (n > 0) {
            noites += n;
            receita += Number(r.total);
          }
        }
        const recentes = reservas.filter((r) => r.created_at >= `${addDays(hoje, -30)}T00:00:00`).length;
        const bruto = await chamarIa(instrucoesPrecificacao(), pedidoPrecificacao({ hoje, imoveis, sugestoes: revisar, reservasRecentes: recentes, diariaMedia: noites ? receita / noites : null }), 3000);
        const an = interpretarPrecificacao(bruto, revisar, imoveis);
        if (an) {
          sugs = aplicarIa(sugs, an.ajustes);
          resumoIa = an.resumo;
        }
      }
    } catch (e) {
      console.warn("[preco-auto] IA indisponível:", e);
    }
  }

  // mínimo/máximo do imóvel e regras de estadia mínima (a regra vale, menos em buraco entre reservas)
  const porId = new Map(alvo.map((l) => [l.id, l]));
  const limitados = sugs
    .map((s) => {
      const l = porId.get(s.listing_id)!;
      const preco = limitar(s.sugerido, l.preco_auto_min, l.preco_auto_max);
      const buraco = s.motivos.some((m) => m.startsWith("Buraco"));
      const minRegra = estadiaMinima(l, s.date, regras, null);
      const estadia = buraco ? s.estadiaSugerida : Math.max(s.estadiaSugerida, minRegra);
      return { ...s, sugerido: preco, estadiaSugerida: estadia };
    })
  ;

  // acrescimos do periodo (Reveillon, Carnaval...): em cima do sugerido, depois do minimo/maximo
  const { data: acr } = await db().from("ch_acrescimos").select("nome,de,ate,pct,imoveis").eq("cliente_id", clienteId).eq("ativo", true).gte("ate", hoje);
  const finais = aplicarAcrescimos(limitados, ((acr ?? []) as Acrescimo[]).map((a) => ({ ...a, pct: Number(a.pct) }))).filter(mudou);

  const atual = new Map(tarifas.map((t) => [`${t.listing_id}|${t.date}`, t]));
  const rows = finais.map((s) => {
    const l = porId.get(s.listing_id)!;
    return {
      listing_id: s.listing_id,
      date: s.date,
      price: s.sugerido === l.base_price ? null : s.sugerido,
      min_stay: s.estadiaSugerida === l.min_stay ? null : s.estadiaSugerida,
      closed: atual.get(`${s.listing_id}|${s.date}`)?.closed ?? false,
      updated_at: new Date().toISOString(),
      synced_at: null,
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error: e } = await db().from("ch_rates").upsert(rows.slice(i, i + 500), { onConflict: "listing_id,date" });
    if (e) throw new Error(e.message);
  }

  // fila da Channex: faixas de dias seguidos por imóvel (só conectados)
  const { enqueue, processQueue } = await import("./channex.server");
  for (const l of alvo.filter((x) => x.channex_rate_plan_id)) {
    const datas = rows.filter((r) => r.listing_id === l.id).map((r) => r.date).sort();
    let ini: string | null = null;
    let fim: string | null = null;
    for (const d of datas) {
      if (fim && addDays(fim, 1) === d) fim = d;
      else {
        if (ini && fim) await enqueue([l.id], ini, fim, "preco-auto", ["rate", "min_stay"]);
        ini = d;
        fim = d;
      }
    }
    if (ini && fim) await enqueue([l.id], ini, fim, "preco-auto", ["rate", "min_stay"]);
  }
  if (rows.length) await processQueue().catch((e: unknown) => console.warn("[preco-auto] fila Channex:", e));

  const sobe = finais.filter((s) => s.sugerido > s.atual).length;
  const desce = finais.filter((s) => s.sugerido < s.atual).length;
  const resumo = `${rows.length} noite(s) ajustada(s) em ${alvo.length} imóvel(is): ${sobe} para cima, ${desce} para baixo.${resumoIa ? ` IA: ${resumoIa}` : ""}`;
  await db().from("ch_preco_auto_log").insert({ cliente_id: clienteId, imoveis: alvo.length, noites_alteradas: rows.length, resumo });
  return { imoveis: alvo.length, noites: rows.length, resumo };
}

/** Roda para todos os clientes que têm algum imóvel com o automático ligado. */
export async function precoAutoTodos() {
  const { data, error } = await db().from("ch_listings").select("cliente_id").eq("preco_auto", true).eq("active", true);
  if (error) throw new Error(error.message);
  const clientes = [...new Set(((data ?? []) as { cliente_id: string | null }[]).map((x) => x.cliente_id).filter((x): x is string => !!x))];
  const out: { cliente: string; ok: boolean; noites?: number; erro?: string }[] = [];
  for (const c of clientes) {
    try {
      const r = await precoAutoCliente(c);
      out.push({ cliente: c, ok: true, noites: r.noites });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      out.push({ cliente: c, ok: false, erro: msg });
      await db().from("ch_preco_auto_log").insert({ cliente_id: c, erro: msg.slice(0, 500) });
    }
  }
  return out;
}
