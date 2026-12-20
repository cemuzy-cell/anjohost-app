import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";
import { inspectCountersigned, inspectSignedPdf } from "./pdf-signature";

function bytesToLatin1(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return s;
}

/** The cleaner sends back the contract she signed on gov.br; the file must carry a digital signature. */
export const submitSignedContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ path: z.string().min(5).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.path.startsWith(`${userId}/`)) throw new Error("Arquivo inválido.");
    const { data: isCleaner } = await supabase.rpc("has_role", { _user_id: userId, _role: "cleaner" });
    if (!isCleaner) throw new Error("Só diaristas enviam o contrato.");
    const { data: row } = await supabase.from("cleaner_contracts").select("user_id, signed_at").eq("user_id", userId).maybeSingle();
    if (!row) throw new Error("Preencha e salve seus dados do contrato primeiro.");
    if (row.signed_at) throw new Error("Seu contrato já foi enviado.");

    const { data: file, error } = await supabase.storage.from("cadastros").download(data.path);
    if (error || !file) throw new Error("Não conseguimos ler o arquivo enviado. Tente de novo.");
    if (file.size > 20 * 1024 * 1024) throw new Error("O arquivo passa de 20 MB.");
    const check = inspectSignedPdf(bytesToLatin1(new Uint8Array(await file.arrayBuffer())));
    if (!check.isPdf) throw new Error("Envie o contrato em PDF, do jeito que o gov.br devolve depois de assinar.");
    if (!check.signed) throw new Error("Esse PDF não tem assinatura digital. Assine no gov.br e envie o arquivo que ele devolve.");

    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { error: uErr } = await supabaseAdmin
      .from("cleaner_contracts")
      .update({ signed_path: data.path, signed_at: new Date().toISOString(), govbr_detected: check.govbr, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (uErr) throw new Error("Não foi possível salvar o contrato. Tente de novo.");
    const { data: cleared } = await supabaseAdmin.rpc("refresh_cleaner_clearance", { _uid: userId });
    return { cleared: !!cleared, govbr: check.govbr };
  });

/** The Master sends the cleaner's contract back with the Anjo Host's gov.br signature added on top of hers. */
export const submitCompanySignedContract = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ cleanerId: z.string().uuid(), path: z.string().min(5).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: isMaster } = await supabase.rpc("has_role", { _user_id: userId, _role: "master" });
    if (!isMaster) throw new Error("Apenas o Master registra a assinatura da Anjo Host.");
    if (!data.path.startsWith(`${data.cleanerId}/`)) throw new Error("Arquivo inválido.");
    const { data: row } = await supabase.from("cleaner_contracts").select("signed_path, signed_at, company_signed_at").eq("user_id", data.cleanerId).maybeSingle();
    if (!row?.signed_at || !row.signed_path) throw new Error("A diarista ainda não enviou o contrato assinado.");
    if (row.company_signed_at) throw new Error("A Anjo Host já assinou este contrato.");

    const [orig, next] = await Promise.all([
      supabase.storage.from("cadastros").download(row.signed_path),
      supabase.storage.from("cadastros").download(data.path),
    ]);
    if (orig.error || !orig.data || next.error || !next.data) throw new Error("Não conseguimos ler os arquivos. Tente de novo.");
    if (next.data.size > 20 * 1024 * 1024) throw new Error("O arquivo passa de 20 MB.");
    const check = inspectCountersigned(
      bytesToLatin1(new Uint8Array(await orig.data.arrayBuffer())),
      bytesToLatin1(new Uint8Array(await next.data.arrayBuffer())),
    );
    if (!check.isPdf) throw new Error("Envie o contrato em PDF, do jeito que o gov.br devolve depois de assinar.");
    if (!check.sameDocument) throw new Error("Esse arquivo não é o contrato que a diarista assinou. Baixe o contrato dela aqui, assine esse mesmo arquivo no gov.br e envie de novo.");
    if (!check.newSignature) throw new Error("Não encontramos a assinatura da Anjo Host nesse arquivo. Assine no gov.br e envie o arquivo que ele devolve.");

    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from("cleaner_contracts")
      .update({ company_signed_path: data.path, company_signed_at: now, company_signed_by: userId, company_govbr_detected: check.govbr, updated_at: now })
      .eq("user_id", data.cleanerId);
    if (error) throw new Error("Não foi possível salvar o contrato. Tente de novo.");
    return { govbr: check.govbr };
  });
