import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import type { Channel } from "@/modules/atendimento/lib/channels";

type Conversation = Database["public"]["Tables"]["conversations"]["Row"];
type Message = Database["public"]["Tables"]["messages"]["Row"];
const at = "2026-11-05T18:00:00.000Z";
const samples: Array<{ channel: Channel; name: string; topic: string; answer: string }> = [
  { channel: "airbnb", name: "Hóspede Exemplo A", topic: "Boa tarde! Qual é o horário de check-in?", answer: "Boa tarde! Vou conferir os detalhes da sua reserva e confirmar o horário." },
  { channel: "booking", name: "Hóspede Exemplo B", topic: "Podemos deixar as malas antes de entrar?", answer: "Olá! Vamos verificar a disponibilidade e retornar com uma orientação." },
  { channel: "guesty_outros", name: "Hóspede Exemplo C", topic: "Gostaria de confirmar minha reserva.", answer: "Olá! Vamos conferir os dados para confirmar sua estadia." },
  { channel: "whatsapp_hospede", name: "Cliente Exemplo", topic: "O apartamento tem Wi-Fi?", answer: "Olá! Sim, o apartamento deste exemplo oferece Wi-Fi." },
  { channel: "whatsapp_proprietario", name: "Proprietário Exemplo", topic: "Gostaria do relatório de reservas do mês.", answer: "Boa tarde! Vamos preparar o relatório do apartamento deste exemplo." },
];

/** Entirely fictional, never written to provider tables or associated with real contacts. */
export const demoConversations: Conversation[] = samples.flatMap((s, i) => [0, 1, 2].map((n) => ({
  id: `d0000000-0000-4000-8000-${String(i * 3 + n + 1).padStart(12, "0")}`,
  external_id: `demo:${i}:${n}`, channel: s.channel, source: "demo",
  contact_name: `${s.name}${n ? ` ${n + 1}` : ""}`, contact_phone: null, contact_email: null,
  listing_name: `Apartamento Exemplo ${i + 1}`, reservation_code: `DEMO-${i + 1}${n + 1}`,
  check_in: null, check_out: null, assigned_to: null, assigned_at: null,
  status: n === 2 ? "resolvida" : "aberta", unread_count: n === 0 ? 1 : 0,
  is_group: false, reopened_at: null, reply_module: null, external_updated_at: null,
  last_message_preview: s.topic, last_message_direction: "in", last_message_at: at,
  last_inbound_at: at, created_at: at, updated_at: at,
})));

export function demoThread(id: string): { messages: Message[]; events: [] } {
  const conv = demoConversations.find((c) => c.id === id);
  const sample = samples.find((s) => s.channel === conv?.channel);
  if (!conv || !sample) return { messages: [], events: [] };
  return { events: [], messages: [sample.topic, sample.answer, "Muito obrigado pelo atendimento!"].map((body, i) => ({
    id: `${conv.id}:msg:${i}`, conversation_id: conv.id, body,
    direction: i === 1 ? "out" : "in", sender_name: i === 1 ? "Atendente Exemplo" : conv.contact_name,
    sent_by: null, sent_via: i === 1 ? "app" : "celular", status: i === 1 ? "read" : null,
    created_at: `2026-11-05T18:0${i}:00.000Z`, external_id: null, error: null,
    media_id: null, media_mime: null, media_name: null, media_type: null, status_at: {},
  })) };
}