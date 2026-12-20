// Leitura e gravacao das telas de operacao (Hoje, Tarefas, Mensagens, Hospedes, Avaliacoes, Regras, Guia).
import { useEffect, useState } from "react";
import { db } from "./db";
import { addDays, todayKey } from "./dates";
import type { Envio, Imovel, Modelo, Reserva, Tarefa } from "./hospedagem";

export function falhou(error: { message: string } | null | undefined) {
  if (error) throw new Error(error.message);
}

export const RESERVA_COLS = "id,listing_id,guest_name,phone,email,guests,channel,check_in,check_out,total,valor_pago,status,ota_code,hora_entrada,hora_saida,guia_token,created_at";
export const IMOVEL_COLS = "id,name,short_name,hora_entrada_padrao,hora_saida_padrao,contrato_fim,proprietario,guia,active,politica_id";

export async function imoveis(): Promise<(Imovel & { politica_id: string | null })[]> {
  const { data, error } = await db.from("ch_listings").select(IMOVEL_COLS).order("sort_order").order("name");
  falhou(error);
  return ((data ?? []) as (Imovel & { politica_id: string | null })[]).map((i) => ({ ...i, guia: i.guia ?? {} }));
}

export async function reservasEntre(de: string, ate: string, incluirCanceladas = false): Promise<Reserva[]> {
  let q = db.from("ch_bookings").select(RESERVA_COLS).lt("check_in", ate).gte("check_out", de).order("check_in");
  if (!incluirCanceladas) q = q.neq("status", "cancelada");
  const { data, error } = await q;
  falhou(error);
  return ((data ?? []) as Reserva[]).map((r) => ({ ...r, total: r.total == null ? null : Number(r.total), valor_pago: Number(r.valor_pago ?? 0) }));
}

export async function tarefasEntre(de: string, ate: string): Promise<Tarefa[]> {
  const { data, error } = await db.from("op_tarefas").select("*").gte("data", de).lte("data", ate).neq("status", "cancelada").order("data").order("inicio_apos");
  falhou(error);
  return (data ?? []) as Tarefa[];
}

export async function tarefasAtrasadas(hoje: string): Promise<Tarefa[]> {
  const { data, error } = await db.from("op_tarefas").select("*").lt("data", hoje).in("status", ["pendente", "em_andamento"]).order("data");
  falhou(error);
  return (data ?? []) as Tarefa[];
}

export async function modelos(): Promise<Modelo[]> {
  const { data, error } = await db.from("msg_modelos").select("*").order("ordem").order("created_at");
  falhou(error);
  return (data ?? []) as Modelo[];
}

export async function envios(bookingIds: string[]): Promise<Envio[]> {
  if (!bookingIds.length) return [];
  const { data, error } = await db.from("msg_envios").select("id,modelo_id,booking_id,status,enviada_em").in("booking_id", bookingIds);
  falhou(error);
  return (data ?? []) as Envio[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function contar(tabela: string, filtro: (q: any) => any): Promise<number> {
  const { count } = (await filtro(db.from(tabela).select("id", { count: "exact", head: true }))) as { count: number | null };
  return count ?? 0;
}

export type Pessoa = { id: string; nome: string };

/** Equipe do cliente atual (para atribuir tarefas). */
export function useEquipe(): Pessoa[] {
  const [lista, setLista] = useState<Pessoa[]>([]);
  useEffect(() => {
    void (async () => {
      const { data: m } = await db.from("ah_membros").select("user_id").eq("ativo", true);
      const ids = ((m ?? []) as { user_id: string }[]).map((x) => x.user_id);
      if (!ids.length) return;
      const { data: p } = await db.from("profiles").select("id,full_name,nome,email").in("id", ids);
      setLista(
        ((p ?? []) as { id: string; full_name: string | null; nome: string | null; email: string | null }[])
          .map((x) => ({ id: x.id, nome: x.full_name || x.nome || x.email?.split("@")[0] || "Pessoa" }))
          .sort((a, b) => a.nome.localeCompare(b.nome)),
      );
    })();
  }, []);
  return lista;
}

export function appUrl(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

export function whatsappLink(telefone: string | null | undefined, texto: string): string | null {
  const d = (telefone ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  const n = d.length <= 11 ? `55${d}` : d;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

export const hojeKey = todayKey;
export const semanaKey = () => addDays(todayKey(), 7);
export const dataBR = (k: string) => k.split("-").reverse().join("/");
