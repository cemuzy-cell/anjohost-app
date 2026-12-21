import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { addDays } from "./dates";
import { instrucoesPrecificacao, interpretarPrecificacao, pedidoPrecificacao, type AnaliseIa, type ImovelPreco, type Sugestao } from "./precificacao";
import { TIPOS_OCORRENCIA, instrucoesOcorrencia, interpretarOcorrencia, pedidoOcorrencia, type Plano, type TipoOcorrencia } from "./ocorrencias";
import { CANAIS_ANUNCIO, instrucoesAnuncio, interpretarAnuncio, pedidoAnuncio, type CanalAnuncio, type Revisao } from "./anuncio";
import type { ImagemIa } from "./ia.server";
import { idiomaDoCliente, paraIdioma } from "./ia-idioma";

// Agentes de IA (exigem login; leem com as permissoes do usuario, entao respeitam o cliente atual).

type Q = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown }>;
};
type Falha = { ok: false; error: string; semChave?: boolean };

export const SEM_IA = "Os agentes de IA fazem parte do plano Completo. Fale com a Anjo Host para mudar de plano.";

/** O cliente atual tem o bloco de IA (plano Completo)? */
async function temIa(db: Q): Promise<boolean> {
  const { data } = await db.rpc("tem_bloco", { _bloco: "ia" });
  return data === true;
}

function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function erro(e: unknown): Falha {
  const msg = e instanceof Error ? e.message : String(e);
  return { ok: false, error: msg, semChave: e?.constructor?.name === "IaIndisponivel" || /chave|créditos/i.test(msg) };
}

// ---------- precificacao ----------

export const analisarPrecos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { imoveis: ImovelPreco[]; sugestoes: Sugestao[] }) => ({
    imoveis: (d.imoveis ?? []).slice(0, 50),
    sugestoes: (d.sugestoes ?? []).slice(0, 400),
  }))
  .handler(async ({ data, context }): Promise<({ ok: true } & AnaliseIa) | Falha> => {
    try {
      if (!data.sugestoes.length) return { ok: false, error: "Não há noites livres no período para analisar." };
      const db = context.supabase as unknown as Q;
      if (!(await temIa(db))) return { ok: false, error: SEM_IA };
      const hoje = hojeSP();
      const ids = data.imoveis.map((i) => i.id);
      const [recentes, passadas] = await Promise.all([
        db.from("ch_bookings").select("id", { count: "exact", head: true }).in("listing_id", ids).gte("created_at", `${addDays(hoje, -30)}T00:00:00`),
        db.from("ch_bookings").select("check_in,check_out,total").in("listing_id", ids).neq("status", "cancelada").gte("check_in", addDays(hoje, -90)).lt("check_in", hoje),
      ]);
      let noites = 0;
      let receita = 0;
      for (const r of (passadas.data ?? []) as { check_in: string; check_out: string; total: number | null }[]) {
        if (r.total == null) continue;
        const n = Math.round((Date.parse(r.check_out) - Date.parse(r.check_in)) / 86_400_000);
        if (n > 0) {
          noites += n;
          receita += Number(r.total);
        }
      }
      const { chamarIa } = await import("./ia.server");
      const bruto = await chamarIa(
        paraIdioma(instrucoesPrecificacao(), await idiomaDoCliente(db)),
        pedidoPrecificacao({ hoje, imoveis: data.imoveis, sugestoes: data.sugestoes, reservasRecentes: recentes.count ?? 0, diariaMedia: noites ? receita / noites : null }),
        3000,
      );
      const r = interpretarPrecificacao(bruto, data.sugestoes, data.imoveis);
      if (!r) return { ok: false, error: "A IA não conseguiu montar a análise. Tente de novo." };
      return { ok: true, ...r };
    } catch (e) {
      console.error("analisarPrecos:", e);
      return erro(e);
    }
  });

// ---------- ocorrencias ----------

export const planejarOcorrencia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tipo: TipoOcorrencia; descricao: string; canal?: string | null; bookingId?: string | null; listingId?: string | null; id?: string | null }) => {
    const descricao = String(d.descricao ?? "").slice(0, 6000);
    if (!descricao.trim()) throw new Error("Conte o que aconteceu.");
    const tipo = (d.tipo in TIPOS_OCORRENCIA ? d.tipo : "outro") as TipoOcorrencia;
    return { tipo, descricao, canal: d.canal || null, bookingId: d.bookingId || null, listingId: d.listingId || null, id: d.id || null };
  })
  .handler(async ({ data, context }): Promise<({ ok: true; id: string | null; plano: Plano }) | Falha> => {
    try {
      const db = context.supabase as unknown as Q;
      if (!(await temIa(db))) return { ok: false, error: SEM_IA };
      type R = { guest_name: string; check_in: string; check_out: string; total: number | null; listing_id: string; channel: string };
      let reserva = null as R | null;
      if (data.bookingId) {
        const { data: b } = await db.from("ch_bookings").select("guest_name,check_in,check_out,total,listing_id,channel").eq("id", data.bookingId).maybeSingle();
        reserva = (b as R | null) ?? null;
      }
      const listingId = reserva?.listing_id ?? data.listingId;
      let imovel: string | null = null;
      if (listingId) {
        const { data: l } = await db.from("ch_listings").select("name").eq("id", listingId).maybeSingle();
        imovel = (l as { name: string } | null)?.name ?? null;
      }
      const { data: acesso } = await db.rpc("meu_acesso");
      const empresa = ((acesso as { cliente_nome?: string } | null)?.cliente_nome || "Anjo Host").trim();
      const canal = data.canal || reserva?.channel || null;

      const { chamarIa } = await import("./ia.server");
      const bruto = await chamarIa(
        paraIdioma(instrucoesOcorrencia(empresa), await idiomaDoCliente(db)),
        pedidoOcorrencia({
          tipo: data.tipo,
          descricao: data.descricao,
          canal,
          imovel,
          hoje: hojeSP(),
          reserva: reserva ? { hospede: reserva.guest_name, check_in: reserva.check_in, check_out: reserva.check_out, total: reserva.total == null ? null : Number(reserva.total) } : null,
        }),
        2500,
      );
      const plano = interpretarOcorrencia(bruto);
      if (!plano) return { ok: false, error: "A IA não conseguiu montar o plano. Tente de novo." };

      const linha = { booking_id: data.bookingId, listing_id: listingId ?? null, tipo: data.tipo, canal, descricao: data.descricao, plano };
      const q = data.id ? db.from("ocorrencias").update(linha).eq("id", data.id) : db.from("ocorrencias").insert(linha);
      const { data: salvo } = await q.select("id").maybeSingle();
      return { ok: true, id: (salvo as { id: string } | null)?.id ?? data.id, plano };
    } catch (e) {
      console.error("planejarOcorrencia:", e);
      return erro(e);
    }
  });

// ---------- anuncio ----------

export const revisarAnuncio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { listingId?: string | null; canal: CanalAnuncio; titulo: string; descricao: string; comodidades: string; local: string; publico: string; fotos: ImagemIa[] }) => {
      const fotos = (d.fotos ?? [])
        .slice(0, 12)
        .filter((f) => ["image/jpeg", "image/png", "image/webp"].includes(f.media_type) && typeof f.data === "string" && f.data.length < 1_600_000);
      if (!String(d.titulo ?? "").trim() && !String(d.descricao ?? "").trim() && !fotos.length) throw new Error("Cole o título, a descrição ou envie fotos.");
      return {
        listingId: d.listingId || null,
        canal: (d.canal in CANAIS_ANUNCIO ? d.canal : "airbnb") as CanalAnuncio,
        titulo: String(d.titulo ?? "").slice(0, 200),
        descricao: String(d.descricao ?? "").slice(0, 8000),
        comodidades: String(d.comodidades ?? "").slice(0, 2000),
        local: String(d.local ?? "").slice(0, 300),
        publico: String(d.publico ?? "").slice(0, 300),
        fotos,
      };
    },
  )
  .handler(async ({ data, context }): Promise<({ ok: true; revisao: Revisao }) | Falha> => {
    try {
      const db = context.supabase as unknown as Q;
      if (!(await temIa(db))) return { ok: false, error: SEM_IA };
      const { chamarIa } = await import("./ia.server");
      const bruto = await chamarIa(paraIdioma(instrucoesAnuncio(data.canal), await idiomaDoCliente(db)), pedidoAnuncio({ ...data, qtdFotos: data.fotos.length }), 4000, data.fotos);
      const revisao = interpretarAnuncio(bruto, data.canal, data.fotos.length);
      if (!revisao) return { ok: false, error: "A IA não conseguiu revisar o anúncio. Tente de novo." };
      await db.from("ia_anuncios").insert({ listing_id: data.listingId, canal: data.canal, titulo: data.titulo || null, nota: revisao.nota, revisao });
      return { ok: true, revisao };
    } catch (e) {
      console.error("revisarAnuncio:", e);
      return erro(e);
    }
  });
