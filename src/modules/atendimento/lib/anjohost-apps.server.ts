import { APP_URL } from "@/lib/app-url";
// Server-only read access to the other AnjoHost apps (AnjoHost Memo and Investor Hub).
// Both apps already expose a read-only "v1" API protected by their own shared key
// (header x-api-key); each key is saved here as a secret.
import { accessAllowed, bestMatch, memoFacts, normalize, type SourceStatus } from "@/modules/atendimento/lib/suggest-context";
import { linkedPropertyIds, type HubLink } from "@/modules/atendimento/lib/owner-report-rules";

export type { SourceStatus };

type AppKey = "memo" | "invest";

const APPS: Record<AppKey, { label: string; url: string; secret: string }> = {
  memo: {
    label: "Anjo Host Memo",
    url: `${APP_URL}/api/inventario/public/v1/acomodacoes?sem_fotos=true`,
    secret: "ANJOHOST_MEMO_API_KEY",
  },
  invest: {
    label: "Investor Hub",
    url: `${APP_URL}/api/proprietario/public/v1/properties`,
    secret: "ANJOHOST_INVEST_API_KEY",
  },
};

class NotConnected extends Error {}

async function callApp<T>(key: AppKey, url = APPS[key].url, timeoutMs = 8000): Promise<T> {
  const app = APPS[key];
  const apiKey = process.env[app.secret];
  if (!apiKey) throw new NotConnected("Chave de API não configurada");
  const res = await fetch(url, {
    headers: { "x-api-key": apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (res.status === 401 || res.status === 403) throw new Error("Chave de API recusada pelo app");
  if (res.status === 404 || res.status === 406 || res.status === 307) throw new NotConnected("A API do app ainda não está publicada");
  if (res.status === 503) throw new NotConnected("A chave ainda não foi configurada no app");
  if (!res.ok) throw new Error(`O app respondeu ${res.status}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new NotConnected("A API do app ainda não está publicada");
  }
}

export type ConvForContext = {
  channel: string;
  listing_name: string | null;
  contact_name: string | null;
  check_in: string | null;
  check_out: string | null;
  /** Investor Hub owners/apartments this conversation was linked to by the team (owner chats). */
  hub_links?: HubLink[];
};

const isOwnerChannel = (c: ConvForContext) => c.channel === "whatsapp_proprietario";

async function memoContext(conv: ConvForContext, recentText: string) {
  const body = await callApp<{ acomodacoes?: Array<Record<string, unknown>> }>("memo");
  const rows = body.acomodacoes ?? [];
  if (rows.length === 0) return { facts: "", detail: "Nenhuma acomodação recebida" };
  const owner = isOwnerChannel(conv);
  const linkedApartment = conv.hub_links?.find((l) => l.kind === "property")?.label;
  const match = bestMatch(
    conv.listing_name || linkedApartment,
    rows,
    (r) => (owner ? [r["apelido"], r["nome"], r["proprietario"]] : [r["apelido"], r["nome"], r["predio"]]) as string[],
    owner ? `${conv.contact_name ?? ""} ${recentText}` : recentText,
  );
  if (!match) return { facts: "", detail: "Apartamento não identificado" };
  const name = String(match["apelido"] || match["nome"] || "apartamento");
  const withAccess = accessAllowed(conv.channel, conv.check_in);
  return {
    facts: `Acomodação (${name}):\n${memoFacts(match, owner, withAccess).join("\n")}`,
    detail: withAccess ? `${name} · com senha (dia do check-in)` : name,
  };
}

type InvestBody = {
  data?: Array<{
    id: string;
    name: string;
    neighborhood?: string | null;
    city?: string | null;
    owners?: Array<{ id?: string | null; name?: string | null }>;
  }>;
};

async function investContext(conv: ConvForContext, recentText: string) {
  const body = await callApp<InvestBody>("invest");
  const list = body.data ?? [];
  if (list.length === 0) return { facts: "", detail: "Nenhum imóvel recebido" };
  const owner = isOwnerChannel(conv);

  let matched: typeof list = [];
  if (conv.hub_links?.length) {
    const ids = new Set(linkedPropertyIds(conv.hub_links, list.map(toInvestProperty)));
    matched = list.filter((p) => ids.has(p.id));
  }
  if (matched.length === 0 && owner && conv.contact_name) {
    const target = normalize(conv.contact_name);
    matched = list.filter((p) => (p.owners ?? []).some((o) => normalize(o.name) === target));
  }
  if (matched.length === 0) {
    const one = bestMatch(conv.listing_name, list, (p) => [p.name], recentText);
    if (one) matched = [one];
  }
  if (matched.length === 0) return { facts: "", detail: "Imóvel não identificado" };

  // Only names and location go to the AI — never owner e-mails or money amounts.
  const lines = matched.slice(0, 5).map((p) => {
    const where = [p.neighborhood, p.city].filter(Boolean).join(", ");
    const owners = owner
      ? (p.owners ?? []).map((o) => o.name).filter(Boolean).join(", ")
      : "";
    return `- Imóvel ${p.name}${where ? ` (${where})` : ""}${owners ? ` · proprietário(s): ${owners}` : ""}`;
  });
  return {
    facts: `${owner ? "Imóveis deste proprietário" : "Imóvel"}:\n${lines.join("\n")}`,
    detail: matched.map((p) => p.name).slice(0, 3).join(", "),
  };
}

/** Gathers apartment facts from both apps; failures never block the suggestion. */
export async function gatherAppContext(conv: ConvForContext, recentText: string) {
  const run = async (key: AppKey) => {
    const app = APPS[key];
    try {
      const r = key === "memo" ? await memoContext(conv, recentText) : await investContext(conv, recentText);
      return {
        facts: r.facts,
        status: { key, label: app.label, status: r.facts ? "ok" : "sem_dados", detail: r.detail } as SourceStatus,
      };
    } catch (e) {
      if (e instanceof NotConnected)
        return { facts: "", status: { key, label: app.label, status: "nao_conectado", detail: e.message } as SourceStatus };
      console.error(`${app.label} context failed:`, e);
      return {
        facts: "",
        status: {
          key,
          label: app.label,
          status: "erro",
          detail: e instanceof Error ? e.message.slice(0, 200) : "Falha ao consultar",
        } as SourceStatus,
      };
    }
  };
  const [memo, invest] = await Promise.all([run("memo"), run("invest")]);
  return { memo, invest };
}

export type InvestProperty = { id: string; name: string; owners: string[]; ownerIds: string[] };

function toInvestProperty(p: NonNullable<InvestBody["data"]>[number]): InvestProperty {
  const owners = (p.owners ?? []).filter((o) => o.id);
  return { id: p.id, name: p.name, owners: owners.map((o) => o.name ?? ""), ownerIds: owners.map((o) => o.id as string) };
}

/** Investor Hub apartments with owner names only (for picking whose monthly report to generate). */
export async function investProperties(): Promise<InvestProperty[]> {
  const body = await callApp<InvestBody>("invest");
  return (body.data ?? []).map(toInvestProperty);
}

/**
 * Raw month data for one apartment from Investor Hub's monthly-report API, so the PDF is built
 * with the same rules as the owner panel. Throws NotConnected while that API is not published.
 */
export async function investMonthlyReport(propertyId: string, month: string): Promise<unknown> {
  const url = `${APP_URL}/api/proprietario/public/v1/monthly-report?property_id=${encodeURIComponent(propertyId)}&month=${encodeURIComponent(month)}`;
  return callApp<unknown>("invest", url, 15000);
}

export function isNotConnected(e: unknown): e is Error {
  return e instanceof NotConnected;
}
