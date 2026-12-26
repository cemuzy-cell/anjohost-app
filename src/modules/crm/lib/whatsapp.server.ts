// Agente de WhatsApp (servidor): webhook oficial da Meta (Cloud API), IA e envio. Chaves so nos segredos do Cloudflare.
import { supabaseAdmin } from "@/modules/crm/integrations/supabase/client.server";
import {
  RESPOSTA_PADRAO_HUMANO,
  revisarResposta,
  agenteDeveResponder,
  historicoParaIa,
  instrucoesWhatsapp,
  interpretarDecisao,
  lerWebhook,
  planoPorImoveis,
  type WaConfig,
  type WaConversa,
  type WaMensagem,
} from "./whatsapp";

// As tabelas wa_* ainda nao estao nos tipos gerados.
const db = () => supabaseAdmin as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function configWhatsapp() {
  return {
    versao: process.env["WA_API_VERSION"] || "v23.0",
    phoneId: process.env["WA_PHONE_NUMBER_ID"] || "",
    token: process.env["WA_TOKEN"] || "",
    segredo: process.env["WA_APP_SECRET"] || "",
    verificacao: process.env["WA_VERIFY_TOKEN"] || "",
  };
}

export function statusWhatsapp() {
  const c = configWhatsapp();
  return { numero: !!c.phoneId, token: !!c.token, segredo: !!c.segredo, verificacao: !!c.verificacao, ia: !!process.env["ANTHROPIC_API_KEY"] };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Confere a assinatura X-Hub-Signature-256 que a Meta manda em cada chamada. */
export async function assinaturaValida(corpo: string, cabecalho: string | null, segredo: string): Promise<boolean> {
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const esperado = hex(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(corpo)));
  const recebido = cabecalho.slice(7);
  if (recebido.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}

async function graph(caminho: string, corpo: unknown) {
  const c = configWhatsapp();
  if (!c.phoneId || !c.token) throw new Error("WhatsApp ainda não está conectado (faltam WA_PHONE_NUMBER_ID e WA_TOKEN).");
  const r = await fetch(`https://graph.facebook.com/${c.versao}/${c.phoneId}/${caminho}`, {
    method: "POST",
    headers: { authorization: `Bearer ${c.token}`, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const j = (await r.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
  if (!r.ok) {
    if (j.error?.code === 131047) throw new Error("Passaram 24 horas desde a última mensagem do interessado: o WhatsApp só deixa responder com um modelo aprovado.");
    throw new Error(`WhatsApp recusou o envio: ${j.error?.message ?? r.status}`);
  }
  return j;
}

export async function enviarTexto(telefone: string, texto: string): Promise<string | null> {
  const j = await graph("messages", { messaging_product: "whatsapp", recipient_type: "individual", to: telefone, type: "text", text: { preview_url: true, body: texto } });
  return j.messages?.[0]?.id ?? null;
}

async function marcarLida(waMsgId: string) {
  await graph("messages", { messaging_product: "whatsapp", status: "read", message_id: waMsgId }).catch(() => undefined);
}

async function lerConfig(): Promise<WaConfig> {
  const { data } = await db().from("wa_config").select("*").eq("id", 1).maybeSingle();
  return { ativo: false, nome_agente: "Anjo", instrucoes: null, link_essencial: null, link_operacao: null, pausa_horas: 12, ...((data as Partial<WaConfig>) ?? {}) };
}

async function conversa(telefone: string, nome: string | null): Promise<WaConversa> {
  const { data: atual } = await db().from("wa_conversas").select("*").eq("telefone", telefone).maybeSingle();
  if (atual) {
    if (nome && !(atual as WaConversa).nome) await db().from("wa_conversas").update({ nome }).eq("id", (atual as WaConversa).id);
    return { ...(atual as WaConversa), nome: (atual as WaConversa).nome ?? nome };
  }
  const { data: nova, error } = await db().from("wa_conversas").insert({ telefone, nome }).select("*").single();
  if (error) {
    const { data: outra } = await db().from("wa_conversas").select("*").eq("telefone", telefone).single(); // criada em paralelo
    return outra as WaConversa;
  }
  return nova as WaConversa;
}

/** Grava a mensagem; devolve false se ela ja tinha chegado (a Meta reenvia). */
async function gravar(conversaId: string, m: { wa_msg_id: string | null; direcao: "in" | "out"; autor: "cliente" | "agente" | "humano"; tipo: string; texto: string | null }) {
  const { error } = await db().from("wa_mensagens").insert({ conversa_id: conversaId, ...m });
  if (error) {
    if (/duplicate|unique/i.test(error.message)) return false;
    throw new Error(error.message);
  }
  return true;
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function responder(c: WaConversa, waMsgId: string, cfg: WaConfig) {
  // Junta mensagens seguidas: se chegou outra depois desta, a resposta fica para ela.
  await espera(4000);
  const { data: ultima } = await db().from("wa_mensagens").select("wa_msg_id").eq("conversa_id", c.id).eq("direcao", "in").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if ((ultima as { wa_msg_id: string } | null)?.wa_msg_id !== waMsgId) return;
  const { data: atual } = await db().from("wa_conversas").select("*").eq("id", c.id).single();
  if (!agenteDeveResponder(cfg, atual as WaConversa, new Date())) return;

  const { data: hist } = await db().from("wa_mensagens").select("autor,texto,tipo,created_at").eq("conversa_id", c.id).order("created_at", { ascending: false }).limit(20);
  const msgs = ((hist ?? []) as WaMensagem[]).reverse();
  const ultimaCliente = [...msgs].reverse().find((m) => m.autor === "cliente");
  void marcarLida(waMsgId);

  let texto = RESPOSTA_PADRAO_HUMANO;
  let mudanca: Record<string, unknown> = { precisa_humano: true, estado: "humano", motivo_humano: "Mensagem sem texto (áudio, foto ou arquivo)" };
  if (ultimaCliente?.texto) {
    const { chamarIa } = await import("@/modules/reservas/lib/ia.server");
    const lead = c.imoveis || c.cidade ? `\nO que já sabemos do interessado: ${[c.nome, c.imoveis ? `${c.imoveis} imóveis` : null, c.cidade, c.canais, c.sistema_atual].filter(Boolean).join(", ")}` : "";
    const bruto = await chamarIa(instrucoesWhatsapp(cfg), `Conversa até agora:\n${historicoParaIa(msgs, cfg.nome_agente)}${lead}\n\nEscreva a próxima resposta de ${cfg.nome_agente}.`, 900);
    const d = interpretarDecisao(bruto);
    if (!d) return;
    const bloqueio = revisarResposta(d.resposta, cfg);
    texto = bloqueio ? RESPOSTA_PADRAO_HUMANO : d.resposta;
    if (bloqueio) console.warn("[whatsapp] resposta bloqueada pela trava:", bloqueio);
    const imoveis = d.imoveis ?? c.imoveis;
    mudanca = {
      nome: c.nome ?? d.nome,
      imoveis,
      cidade: d.cidade ?? c.cidade,
      canais: d.canais ?? c.canais,
      sistema_atual: d.sistema_atual ?? c.sistema_atual,
      plano_sugerido: d.plano_sugerido ?? planoPorImoveis(imoveis) ?? c.plano_sugerido,
      etapa: c.etapa === "cliente" || c.etapa === "perdido" ? c.etapa : d.etapa,
      resumo: d.resumo ?? c.resumo,
      ...(d.passarParaHumano ? { precisa_humano: true, estado: "humano", motivo_humano: d.motivo ?? "O agente pediu ajuda" } : {}),
      ...(bloqueio ? { precisa_humano: true, estado: "humano", motivo_humano: `Resposta da IA bloqueada pela trava: ${bloqueio}` } : {}),
    };
  }
  const id = await enviarTexto(c.telefone, texto);
  await gravar(c.id, { wa_msg_id: id, direcao: "out", autor: "agente", tipo: "text", texto });
  await db().from("wa_conversas").update({ ...mudanca, ultima_msg_em: new Date().toISOString() }).eq("id", c.id);
}

/** Trata uma chamada do webhook (ja com a assinatura conferida). */
export async function processarWebhook(corpo: unknown) {
  const { entradas, ecos } = lerWebhook(corpo);
  const agora = new Date().toISOString();

  for (const e of ecos) {
    const c = await conversa(e.telefone, null);
    await gravar(c.id, { wa_msg_id: e.waMsgId, direcao: "out", autor: "humano", tipo: "text", texto: e.texto });
    await db().from("wa_conversas").update({ humano_em: agora, ultima_msg_em: agora }).eq("id", c.id);
  }

  if (!entradas.length) return;
  const cfg = await lerConfig();
  const tarefas: Promise<void>[] = [];
  for (const e of entradas) {
    const c = await conversa(e.telefone, e.nome);
    const nova = await gravar(c.id, { wa_msg_id: e.waMsgId, direcao: "in", autor: "cliente", tipo: e.tipo, texto: e.texto });
    if (!nova) continue;
    await db().from("wa_conversas").update({ ultima_msg_em: agora }).eq("id", c.id);
    tarefas.push(responder(c, e.waMsgId, cfg).catch((err) => console.error("whatsapp responder:", err)));
  }
  await Promise.all(tarefas);
}

/** Resposta enviada pela equipe de dentro do app. */
export async function enviarDaEquipe(conversaId: string, texto: string) {
  const { data: c } = await db().from("wa_conversas").select("*").eq("id", conversaId).single();
  if (!c) throw new Error("Conversa não encontrada.");
  const id = await enviarTexto((c as WaConversa).telefone, texto);
  const agora = new Date().toISOString();
  await gravar(conversaId, { wa_msg_id: id, direcao: "out", autor: "humano", tipo: "text", texto });
  await db().from("wa_conversas").update({ humano_em: agora, ultima_msg_em: agora, precisa_humano: false }).eq("id", conversaId);
}
