import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/inventario/integrations/supabase/auth-middleware";
import { vincular, diferencas, type GuestyListing, type MemoAcomodacao } from "@/modules/inventario/lib/guesty-comparar";

// Guesty Open API uses OAuth client credentials; tokens last 24h and Guesty only
// allows a few new tokens per day, so the token is cached in integracao_tokens.
const BASE = "https://open-api.guesty.com/v1";
type Json = Record<string, unknown>;

async function admin() {
  return (await import("@/modules/inventario/integrations/supabase/client.server")).supabaseAdmin;
}

async function novoToken() {
  const id = process.env["GUESTY_CLIENT_ID"];
  const secret = process.env["GUESTY_CLIENT_SECRET"];
  if (!id || !secret) throw new Error("Guesty não configurada");
  const r = await fetch("https://open-api.guesty.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "open-api", client_id: id, client_secret: secret }),
  });
  if (!r.ok) {
    const corpo = await r.text().catch(() => "");
    console.error("Guesty token", r.status, corpo);
    throw new Error(r.status === 429 ? "Limite diário de acessos da Guesty atingido, tente mais tarde" : `Guesty recusou o acesso (${r.status})`);
  }
  const d = (await r.json()) as { access_token: string; expires_in: number };
  const sb = await admin();
  await sb.from("integracao_tokens").upsert({
    servico: "guesty",
    token: d.access_token,
    expira_em: new Date(Date.now() + d.expires_in * 1000).toISOString(),
    atualizado_em: new Date().toISOString(),
  });
  return d.access_token;
}

async function token(forcar = false) {
  if (!forcar) {
    const sb = await admin();
    const { data } = await sb.from("integracao_tokens").select("token, expira_em").eq("servico", "guesty").maybeSingle();
    if (data && new Date(data.expira_em).getTime() - Date.now() > 10 * 60 * 1000) return data.token;
  }
  return novoToken();
}

async function guestyGet(path: string) {
  let t = await token();
  let r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" } });
  if (r.status === 401) {
    t = await token(true);
    r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" } });
  }
  if (!r.ok) {
    console.error("Guesty", r.status, await r.text().catch(() => ""));
    throw new Error(`Guesty respondeu ${r.status}`);
  }
  return (await r.json()) as Json;
}

export const listarGuesty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try {
      const todos: { id: string; codigo: string; nome: string; titulo: string }[] = [];
      const campos = encodeURIComponent("_id nickname title address.full active");
      for (let skip = 0; skip < 3000; skip += 100) {
        const d = await guestyGet(`/listings?limit=100&skip=${skip}&fields=${campos}`);
        const page = (d["results"] ?? []) as Json[];
        for (const l of page) {
          const end = (l["address"] as Json | undefined)?.["full"];
          todos.push({
            id: String(l["_id"] ?? ""),
            codigo: l["active"] === false ? "inativo" : "ativo",
            nome: String(l["nickname"] ?? "").trim(),
            titulo: [l["title"], end].filter(Boolean).join(" · "),
          });
        }
        if (page.length < 100) break;
      }
      return { anuncios: todos, erro: null as string | null };
    } catch (e) {
      return { anuncios: [], erro: (e as Error).message };
    }
  });

export const fotosGuesty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1).max(100).regex(/^[\w-]+$/) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const l = await guestyGet(`/listings/${data.id}?fields=pictures`);
      const fotos = ((l["pictures"] ?? []) as Json[])
        .map((p) => String(p["original"] ?? p["large"] ?? ""))
        .filter((u) => /^https?:\/\//.test(u))
        .map((u) => u.replace(/^http:\/\//, "https://"));
      return { fotos: [...new Set(fotos)], erro: null as string | null };
    } catch (e) {
      return { fotos: [] as string[], erro: (e as Error).message };
    }
  });

const CAMPOS_COMPARAR = [
  "_id nickname title active accommodates address.full address.street wifiName wifiPassword",
  "defaultCheckInTime defaultCheckOutTime integrations.platform integrations.externalUrl pictures._id",
].join(" ");

async function todosListings() {
  const todos: GuestyListing[] = [];
  for (let skip = 0; skip < 3000; skip += 100) {
    const d = await guestyGet(`/listings?limit=100&skip=${skip}&fields=${encodeURIComponent(CAMPOS_COMPARAR)}`);
    const page = (d["results"] ?? []) as GuestyListing[];
    todos.push(...page);
    if (page.length < 100) break;
  }
  return todos;
}

export const compararGuesty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("acomodacoes")
      .select("id, apelido, guests, endereco, wifi, in_out, link_airbnb, fotos, guesty_id")
      .eq("em_distrato", false)
      .order("ordem")
      .order("apelido");
    if (data.id) q = context.supabase.from("acomodacoes").select("id, apelido, guests, endereco, wifi, in_out, link_airbnb, fotos, guesty_id").eq("id", data.id);
    const { data: memo, error } = await q;
    if (error) throw new Error("Falha ao ler acomodações");
    let guesty: GuestyListing[];
    try {
      guesty = await todosListings();
    } catch (e) {
      return { itens: [], guestyFotos: [] as string[], erro: (e as Error).message };
    }
    const itens = vincular(memo as MemoAcomodacao[], guesty).map(({ memo: m, guesty: g }) => ({
      id: m.id,
      apelido: m.apelido,
      vinculoManual: !!m.guesty_id,
      guesty: g ? { id: g._id, nickname: g.nickname ?? "", title: g.title ?? "", active: g.active !== false } : null,
      diferencas: g ? diferencas(m, g) : [],
    }));
    let guestyFotos: string[] = [];
    const g = data.id ? itens[0]?.guesty : null;
    if (g) {
      const l = await guestyGet(`/listings/${g.id}?fields=pictures`);
      guestyFotos = ((l["pictures"] ?? []) as Json[])
        .map((p) => String(p["original"] ?? ""))
        .filter((u) => /^https?:\/\//.test(u));
    }
    return { itens, guestyFotos, erro: null as string | null };
  });
