import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireWriteAccess } from "@/modules/atendimento/lib/write-access";
import {
  canStartWhatsAppConversation,
  channelInfo,
  pmsReplyModule,
  normalizeWhatsAppNumber,
  isWhatsAppWindowOpen,
  replyBlockReason,
  whatsappWindowApplies,
  type Channel,
} from "@/modules/atendimento/lib/channels";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import { decodeOutboundImage } from "@/modules/atendimento/lib/outbound-image";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

async function assertApproved(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("is_approved", { _user_id: ctx.userId });
  if (!data) throw new Error("Seu acesso ainda não foi aprovado pela Supervisão.");
}

export const syncPmsInbox = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { force?: boolean } | undefined) =>
    z.object({ force: z.boolean().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertApproved(context);
    const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
    const { syncPms } = await import("@/modules/atendimento/lib/pms.server");
    const { syncChannexMensagens } = await import("@/modules/atendimento/lib/channex-mensagens.server");
    // Airbnb e Booking pela Channex
    let chx: Awaited<ReturnType<typeof syncChannexMensagens>> | null = null;
    let erroChx = "";
    try {
      chx = await syncChannexMensagens();
    } catch (e) {
      console.error("syncChannexMensagens:", e);
      erroChx = e instanceof Error ? e.message : "Falha ao ler mensagens da Channex";
    }
    // PMS antigo, quando configurado
    try {
      const result = await syncPms(supabaseAdmin, data.force ?? false);
      return { ok: true as const, ...result, updated: result.updated + (chx?.atualizadas ?? 0), channex: chx };
    } catch (e) {
      if (chx) return { ok: true as const, skipped: false, conversations: chx.conversas, updated: chx.atualizadas, channex: chx };
      console.error("syncPmsInbox:", e);
      return { ok: false as const, error: erroChx || (e instanceof Error ? e.message : "Falha ao sincronizar") };
    }
  });

/** Sends one attendant message in an existing conversation (claims it when free) and records who sent it. */
async function deliverReply(context: Ctx, conversationId: string, body: string, image?: { dataUrl: string; name: string }) {
  const { supabase, userId } = context;

  const { data: conv, error } = await supabase
    .from("conversations")
    .select("id, source, channel, external_id, contact_phone, assigned_to, last_inbound_at, reply_module")
    .eq("id", conversationId)
    .single();
  if (error || !conv) return { ok: false as const, error: "Conversa não encontrada" };
  if (image && !canStartWhatsAppConversation(conv.channel as Channel)) {
    return { ok: false as const, error: "Envio de imagens disponível apenas nos WhatsApp conectados à Z-API." };
  }
  const decoded = image ? decodeOutboundImage(image.dataUrl) : null;

  let assigneeName: string | null = null;
  if (conv.assigned_to && conv.assigned_to !== userId) {
    const { data: p } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", conv.assigned_to)
      .maybeSingle();
    assigneeName = p?.full_name ?? null;
  }
  const blocked = replyBlockReason(conv.assigned_to, userId, assigneeName);
  if (blocked) return { ok: false as const, error: blocked };

  if (!conv.assigned_to) {
    const { error: claimErr } = await supabase.rpc("claim_conversation", { p_id: conv.id });
    if (claimErr) return { ok: false as const, error: claimErr.message };
  }

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  const myName = me?.full_name || "Atendente";

  const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
  let mediaPath = "";
  let imageUrl = "";
  if (decoded && image) {
    mediaPath = `zapi/outbound/${conv.id}/${crypto.randomUUID()}.${decoded.extension}`;
    const bucket = supabaseAdmin.storage.from("whatsapp-media");
    const { error: uploadError } = await bucket.upload(mediaPath, decoded.bytes, { contentType: decoded.mime });
    if (uploadError) return { ok: false as const, error: "Não foi possível guardar a imagem. Tente novamente." };
    const { data: signed, error: signError } = await bucket.createSignedUrl(mediaPath, 600);
    if (signError || !signed) {
      await bucket.remove([mediaPath]);
      return { ok: false as const, error: "Não foi possível preparar a imagem. Tente novamente." };
    }
    imageUrl = signed.signedUrl;
  }

  const record = async (externalId: string, status: string, err: string) => {
    const args = {
      p_conversation_id: conv.id,
      p_external_id: externalId,
      p_body: body || "[Foto]",
      p_sent_by: userId,
      p_sender_name: myName,
      p_status: status,
      p_error: err,
    };
    const { error: recErr } = image && decoded
      ? await supabaseAdmin.rpc("record_outbound_image", { ...args, p_media_id: mediaPath, p_mime: decoded.mime, p_name: image.name })
      : await supabaseAdmin.rpc("record_outbound_message", args);
    if (recErr) throw new Error(`Mensagem enviada, mas não foi registrada: ${recErr.message}`);
  };

  if (conv.source === "channex") {
    const { enviarMensagemChannex } = await import("@/modules/atendimento/lib/channex-mensagens.server");
    try {
      const id = await enviarMensagemChannex(conv.external_id, body);
      await record(id ? `chx:${id}` : "", "sent", "");
      return { ok: true as const };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha ao enviar pela Channex";
      await record("", "failed", msg);
      return { ok: false as const, error: msg };
    }
  }

  if (conv.source === "pms") {
    const { sendPmsMessage } = await import("@/modules/atendimento/lib/pms.server");
    try {
      const postId = await sendPmsMessage(
        supabaseAdmin,
        conv.external_id,
        pmsReplyModule(conv.channel as Channel, conv.reply_module),
        body,
      );
      await record(postId ? `pms:${postId}` : "", "sent", "");
      return { ok: true as const };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha ao enviar pelo PMS";
      await record("", "failed", msg);
      return { ok: false as const, error: msg };
    }
  }

  // WhatsApp
  if (whatsappWindowApplies(conv.channel as Channel) && !isWhatsAppWindowOpen(conv.last_inbound_at)) {
    return {
      ok: false as const,
      error:
        "Passaram mais de 24h desde a última mensagem do contato. O WhatsApp só permite responder com um modelo aprovado.",
    };
  }
  const { sendWhatsAppText, reconcileStatuses } = await import("@/modules/atendimento/lib/whatsapp.server");
  const line = conv.channel as "whatsapp_hospede" | "whatsapp_proprietario";
  const result = image
    ? await (await import("@/modules/atendimento/lib/zapi.server")).sendZapiImage(line, conv.contact_phone ?? "", imageUrl, body)
    : await sendWhatsAppText(line, conv.contact_phone ?? "", body);
  if ("error" in result) {
    await record("", "failed", result.error);
    return { ok: false as const, error: result.error };
  }
  await record(result.id, "accepted", "");
  await reconcileStatuses(supabaseAdmin, result.id);
  return { ok: true as const };
}

export const sendReply = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { conversationId: string; body: string; image?: { dataUrl: string; name: string } }) =>
    z
      .object({
        conversationId: z.string().uuid(),
        body: z.string().trim().max(4000),
        image: z.object({ dataUrl: z.string().max(7_000_000), name: z.string().trim().min(1).max(255) }).optional(),
      })
      .refine((v) => Boolean(v.body || v.image), "Escreva a mensagem ou escolha uma imagem")
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertApproved(context);
    return deliverReply(context, data.conversationId, data.body, data.image);
  });

/**
 * Starts (or continues) a WhatsApp conversation with a number typed by the attendant:
 * Z-API confirms the number has WhatsApp and gives its canonical form, an existing chat with that
 * contact is reused, otherwise a new one is created; then the first message goes out as a normal reply.
 */
export const startWhatsAppConversation = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { channel: string; phone: string; name?: string; body: string }) =>
    z
      .object({
        channel: z.enum(["whatsapp_hospede", "whatsapp_proprietario"]),
        phone: z.string().trim().min(1, "Digite o número").max(40),
        name: z.string().trim().max(120).optional(),
        body: z.string().trim().min(1, "Escreva a mensagem").max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertApproved(context);
    const line = data.channel;
    if (!canStartWhatsAppConversation(line)) {
      return { ok: false as const, error: "Este número só pode iniciar conversas com um modelo aprovado pela Meta." };
    }
    const digits = normalizeWhatsAppNumber(data.phone);
    if (!digits) {
      return { ok: false as const, error: "Número inválido. Use DDD + número (ex.: 21 99999-9999) ou +código do país." };
    }
    const { zapiPhoneExists, zapiConfigured } = await import("@/modules/atendimento/lib/zapi.server");
    if (!zapiConfigured(line)) {
      return { ok: false as const, error: `O ${channelInfo(line).label} ainda não foi conectado.` };
    }
    const check = await zapiPhoneExists(line, digits);
    if ("error" in check) return { ok: false as const, error: check.error };
    if (!check.exists) return { ok: false as const, error: "Esse número não tem WhatsApp." };

    const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
    const candidates = [check.phone, digits, check.lid].filter((v): v is string => Boolean(v));
    const { data: existing, error: findErr } = await supabaseAdmin
      .from("conversations")
      .select("id, external_id")
      .eq("source", "whatsapp")
      .eq("channel", line)
      .in("external_id", candidates.map((c) => `${line}:${c}`));
    if (findErr) return { ok: false as const, error: `Não foi possível procurar a conversa: ${findErr.message}` };
    const pick =
      candidates.map((c) => existing?.find((e) => e.external_id === `${line}:${c}`)).find(Boolean) ?? null;

    let conversationId = pick?.id ?? null;
    if (!conversationId) {
      const { data: created, error: insErr } = await supabaseAdmin
        .from("conversations")
        .upsert(
          {
            source: "whatsapp",
            channel: line,
            external_id: `${line}:${check.phone}`,
            contact_phone: check.phone,
            contact_name: data.name || null,
          },
          { onConflict: "source,external_id", ignoreDuplicates: false },
        )
        .select("id")
        .single();
      if (insErr || !created) {
        return { ok: false as const, error: `Não foi possível criar a conversa: ${insErr?.message ?? "erro"}` };
      }
      conversationId = created.id;
    } else if (data.name) {
      await supabaseAdmin
        .from("conversations")
        .update({ contact_name: data.name })
        .eq("id", conversationId)
        .is("contact_name", null);
    }

    const sent = await deliverReply(context, conversationId, data.body);
    return sent.ok
      ? { ok: true as const, conversationId, reused: Boolean(pick) }
      : { ok: false as const, error: sent.error, conversationId };
  });
