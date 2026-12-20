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
