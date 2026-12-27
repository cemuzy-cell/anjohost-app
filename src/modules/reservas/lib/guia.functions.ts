import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Pagina publica do hospede (sem login): tudo e encontrado pelo token secreto da reserva.

type Admin = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (t: string) => any;
};

async function admin(): Promise<Admin> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Admin;
}

async function reservaDoToken(db: Admin, token: string) {
  const { data } = await db
    .from("ch_bookings")
    .select("id,cliente_id,listing_id,guest_name,check_in,check_out,hora_entrada,hora_saida,status,guests")
    .eq("guia_token", token)
    .maybeSingle();
  return data as null | { id: string; cliente_id: string | null; listing_id: string; guest_name: string; check_in: string; check_out: string; hora_entrada: string | null; hora_saida: string | null; status: string; guests: number | null };
}

export const obterGuia = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const r = await reservaDoToken(db, data.token);
    if (!r || r.status === "cancelada") return { ok: false as const };
    const [{ data: l }, { data: c }, { data: ex }] = await Promise.all([
      db.from("ch_listings").select("name,short_name,guia,hora_entrada_padrao,hora_saida_padrao").eq("id", r.listing_id).maybeSingle(),
      r.cliente_id ? db.from("ah_clientes").select("nome,telefone").eq("id", r.cliente_id).maybeSingle() : Promise.resolve({ data: null }),
      db.from("hosp_extras").select("id,nome,descricao,preco,imoveis").eq("cliente_id", r.cliente_id).eq("ativo", true).order("preco"),
    ]);
    const extras = ((ex ?? []) as { id: string; nome: string; descricao: string | null; preco: number; imoveis: string[] }[])
      .filter((e) => !e.imoveis?.length || e.imoveis.includes(r.listing_id))
      .map(({ imoveis: _i, ...e }) => ({ ...e, preco: Number(e.preco) }));
    const guia = (l?.guia ?? {}) as Record<string, unknown>;
    return {
      ok: true as const,
      hospede: (r.guest_name || "").split(" ")[0] ?? "",
      imovel: (l?.short_name || l?.name || "") as string,
      entrada: r.check_in,
      saida: r.check_out,
      horaEntrada: r.hora_entrada || (l?.hora_entrada_padrao as string) || "15:00",
      horaSaida: r.hora_saida || (l?.hora_saida_padrao as string) || "11:00",
      guia: JSON.parse(JSON.stringify(guia)) as Record<string, string | { nome: string; tipo: string; descricao?: string; link?: string }[]>,
      anfitriao: (c?.nome as string) ?? "",
      contato: ((guia["contato"] as string) || (c?.telefone as string) || "").toString(),
      extras,
    };
  });

export const pedirExtra = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().uuid(), extraId: z.string().uuid(), mensagem: z.string().max(500).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const r = await reservaDoToken(db, data.token);
    if (!r || r.status === "cancelada") return { ok: false as const, error: "Reserva não encontrada." };
    const { data: e } = await db.from("hosp_extras").select("id,nome,preco,cliente_id,ativo").eq("id", data.extraId).maybeSingle();
    if (!e || !e.ativo || e.cliente_id !== r.cliente_id) return { ok: false as const, error: "Este extra não está disponível." };
    const { error } = await db.from("hosp_pedidos").insert({ cliente_id: r.cliente_id, booking_id: r.id, extra_id: e.id, nome: e.nome, preco: e.preco, mensagem: data.mensagem || null });
    if (error) return { ok: false as const, error: "Não foi possível registrar o pedido." };
    return { ok: true as const };
  });

// ---------------------------------------------------------------------------------------------
// Ficha dos hospedes: cada pessoa da reserva informa dados, foto do documento (frente e verso)
// e uma selfie. As fotos vao direto para o bucket privado hospedes-docs por URL assinada.

const BUCKET_DOCS = "hospedes-docs";
type Storage = { from: (b: string) => { createSignedUploadUrl: (p: string) => Promise<{ data: { signedUrl: string; path: string } | null; error: unknown }> } };

async function storageAdmin(): Promise<Storage> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return (supabaseAdmin as unknown as { storage: Storage }).storage;
}

export const obterFicha = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ token: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const r = await reservaDoToken(db, data.token);
    if (!r || r.status === "cancelada") return { ok: false as const };
    const [{ data: b }, { data: hs }] = await Promise.all([
      db.from("ch_bookings").select("ficha_enviada_em").eq("id", r.id).maybeSingle(),
      db.from("ch_reserva_hospedes").select("nome,principal,doc_frente,selfie").eq("booking_id", r.id).order("principal", { ascending: false }).order("created_at"),
    ]);
    const lista = ((hs ?? []) as { nome: string; principal: boolean; doc_frente: string | null; selfie: string | null }[]);
    return {
      ok: true as const,
      hospedes: Math.max(1, Number(r.guests) || 1),
      nomePrincipal: r.guest_name || "",
      enviadaEm: (b?.ficha_enviada_em as string | null) ?? null,
      enviados: lista.filter((h) => h.doc_frente && h.selfie).map((h) => h.nome),
    };
  });

export const urlEnvioDocumento = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().uuid(), tipo: z.enum(["frente", "verso", "selfie"]), ext: z.enum(["jpg", "jpeg", "png", "webp", "heic", "heif"]) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const r = await reservaDoToken(db, data.token);
    if (!r || r.status === "cancelada" || !r.cliente_id) return { ok: false as const, error: "Reserva não encontrada." };
    const path = `${r.cliente_id}/${r.id}/${data.tipo}-${crypto.randomUUID()}.${data.ext}`;
    const st = await storageAdmin();
    const { data: up, error } = await st.from(BUCKET_DOCS).createSignedUploadUrl(path);
    if (error || !up) return { ok: false as const, error: "Não foi possível preparar o envio da foto." };
    return { ok: true as const, path, url: up.signedUrl };
  });

const pessoaFicha = z.object({
  nome: z.string().trim().min(3).max(120),
  docTipo: z.enum(["rg", "cnh", "passaporte", "rne", "outro"]),
  documento: z.string().trim().min(4).max(40),
  nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nacionalidade: z.string().trim().max(60).optional().default("Brasileira"),
  telefone: z.string().trim().max(30).optional().default(""),
  email: z.string().trim().max(120).optional().default(""),
  docFrente: z.string().min(10),
  docVerso: z.string().optional().default(""),
  selfie: z.string().min(10),
});

export const salvarFicha = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().uuid(), consentimento: z.literal(true), pessoas: z.array(pessoaFicha).min(1).max(30) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const r = await reservaDoToken(db, data.token);
    if (!r || r.status === "cancelada" || !r.cliente_id) return { ok: false as const, error: "Reserva não encontrada." };
    const prefixo = `${r.cliente_id}/${r.id}/`;
    for (const p of data.pessoas) {
      for (const f of [p.docFrente, p.docVerso, p.selfie].filter(Boolean)) {
        if (!f.startsWith(prefixo) || f.includes("..")) return { ok: false as const, error: "Foto inválida. Envie as fotos de novo." };
      }
    }
    const linhas = data.pessoas.map((p, i) => ({
      cliente_id: r.cliente_id,
      booking_id: r.id,
      nome: p.nome,
      doc_tipo: p.docTipo,
      documento: p.documento,
      nascimento: p.nascimento,
      nacionalidade: p.nacionalidade || null,
      telefone: p.telefone || null,
      email: p.email || null,
      doc_frente: p.docFrente,
      doc_verso: p.docVerso || null,
      selfie: p.selfie,
      principal: i === 0,
      enviado_pelo_hospede: true,
    }));
    // A ficha do hospede substitui a lista da reserva (ele e quem sabe quem vai).
    const { error: e1 } = await db.from("ch_reserva_hospedes").delete().eq("booking_id", r.id);
    if (e1) return { ok: false as const, error: "Não foi possível salvar a ficha." };
    const { error: e2 } = await db.from("ch_reserva_hospedes").insert(linhas);
    if (e2) return { ok: false as const, error: "Não foi possível salvar a ficha." };
    await db.from("ch_bookings").update({ documento: data.pessoas[0]!.documento, ficha_enviada_em: new Date().toISOString() }).eq("id", r.id);
    return { ok: true as const };
  });
