import { supabaseAdmin } from "@/modules/operacao/integrations/supabase/client.server";
import {
  MAX_ITEMS_PER_REQUEST,
  apiExternalId,
  checkinInputSchema,
  checkinRow,
  demandInputSchema,
  demandRow,
  formatZodError,
  readItems,
} from "@/modules/operacao/lib/public-api";

type ItemResult = {
  indice: number;
  ok: boolean;
  id?: string;
  codigo?: number;
  situacao?: "criada" | "ja_existia" | "criado" | "atualizado";
  erro?: string;
};

/** Checks `Authorization: Bearer <key>` (or `x-api-key`) against OPERACAO_API_KEY. Returns an error Response or null. */
export async function authenticateApiRequest(request: Request): Promise<Response | null> {
  const expected = process.env["OPERACAO_API_KEY"];
  if (!expected) return Response.json({ ok: false, erro: "API não configurada" }, { status: 503 });
  const bearer = /^Bearer\s+(\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const provided = bearer ?? request.headers.get("x-api-key") ?? "";
  if (!provided) return Response.json({ ok: false, erro: "Chave da API ausente" }, { status: 401 });
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();
  if (!timingSafeEqual(digest(provided), digest(expected))) {
    return Response.json({ ok: false, erro: "Chave da API inválida" }, { status: 401 });
  }
  return null;
}

export async function readJsonItems(request: Request): Promise<unknown[] | Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, erro: "Corpo da requisição precisa ser JSON" }, { status: 400 });
  }
  const items = readItems(body);
  if (!items || items.length === 0) {
    return Response.json({ ok: false, erro: "Envie um item, uma lista ou { itens: [...] }" }, { status: 400 });
  }
  if (items.length > MAX_ITEMS_PER_REQUEST) {
    return Response.json(
      { ok: false, erro: `Máximo de ${MAX_ITEMS_PER_REQUEST} itens por requisição` },
      { status: 400 },
    );
  }
  return items;
}

/** Team member by e-mail (must have a role), falling back to the first Master. */
async function resolveAuthorFactory() {
  const cache = new Map<string, string | null>();
  let fallback: string | null | undefined;
  return async (email: string | undefined): Promise<string | null> => {
    if (email) {
      if (!cache.has(email)) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .ilike("email", email)
          .maybeSingle();
        let id: string | null = null;
        if (profile) {
          const { data: role } = await supabaseAdmin
            .from("user_roles")
            .select("user_id")
            .eq("user_id", profile.id)
            .maybeSingle();
          id = role?.user_id ?? null;
        }
        cache.set(email, id);
      }
      const found = cache.get(email);
      if (found) return found;
    }
    if (fallback === undefined) {
      const { data } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "master")
        .order("created_at")
        .limit(1)
        .maybeSingle();
      fallback = data?.user_id ?? null;
    }
    return fallback;
  };
}

export async function createDemands(items: unknown[]) {
  const resolveAuthor = await resolveAuthorFactory();
  const results: ItemResult[] = [];
  for (const [indice, raw] of items.entries()) {
    const parsed = demandInputSchema.safeParse(raw);
    if (!parsed.success) {
      results.push({ indice, ok: false, erro: formatZodError(parsed.error) });
      continue;
    }
    const input = parsed.data;
    try {
      const externalId = apiExternalId(input.id_externo);
      if (externalId) {
        const { data: existing } = await supabaseAdmin
          .from("demands")
          .select("id, code")
          .eq("external_id", externalId)
          .maybeSingle();
        if (existing) {
          results.push({ indice, ok: true, id: existing.id, codigo: existing.code, situacao: "ja_existia" });
          continue;
        }
      }
      const author = await resolveAuthor(input.registrado_por_email);
      if (!author) throw new Error("Nenhum usuário da equipe encontrado para registrar a demanda");
      const { data, error } = await supabaseAdmin
        .from("demands")
        .insert(demandRow(input, author))
        .select("id, code")
        .single();
      if (error) throw new Error(error.message);
      await supabaseAdmin.from("demand_updates").insert({
        demand_id: data.id,
        user_id: author,
        note: "Registrada por integração externa (API)",
        status: input.status ?? "aberta",
      });
      results.push({ indice, ok: true, id: data.id, codigo: data.code, situacao: "criada" });
    } catch (e) {
      results.push({ indice, ok: false, erro: e instanceof Error ? e.message : "Falha ao registrar" });
    }
  }
  return results;
}

export async function upsertCheckins(items: unknown[]) {
  const results: ItemResult[] = [];
  for (const [indice, raw] of items.entries()) {
    const parsed = checkinInputSchema.safeParse(raw);
    if (!parsed.success) {
      results.push({ indice, ok: false, erro: formatZodError(parsed.error) });
      continue;
    }
    const input = parsed.data;
    try {
      const externalId = apiExternalId(input.id_externo);
      const row = checkinRow(input);
      if (externalId) {
        const { data: existing } = await supabaseAdmin
          .from("checkins")
          .select("id")
          .eq("external_id", externalId)
          .maybeSingle();
        if (existing) {
          const { error } = await supabaseAdmin.from("checkins").update(row).eq("id", existing.id);
          if (error) throw new Error(error.message);
          results.push({ indice, ok: true, id: existing.id, situacao: "atualizado" });
          continue;
        }
      }
      const { data, error } = await supabaseAdmin
        .from("checkins")
        .insert({ ...row, external_id: externalId })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      results.push({ indice, ok: true, id: data.id, situacao: "criado" });
    } catch (e) {
      results.push({ indice, ok: false, erro: e instanceof Error ? e.message : "Falha ao registrar" });
    }
  }
  return results;
}

export function resultsResponse(results: ItemResult[]) {
  const failed = results.filter((r) => !r.ok).length;
  const status = failed === results.length ? 400 : 200;
  return Response.json(
    { ok: failed === 0, total: results.length, com_erro: failed, resultados: results },
    { status },
  );
}
