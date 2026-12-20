// Pure comparison rules between an accommodation in this app (Memo) and its Guesty listing.

export type MemoAcomodacao = {
  id: string;
  apelido: string;
  guests: string | null;
  endereco: string | null;
  wifi: string | null;
  in_out: string | null;
  link_airbnb: string | null;
  fotos: string[];
  guesty_id: string | null;
};

export type GuestyListing = {
  _id: string;
  nickname?: string;
  title?: string;
  active?: boolean;
  accommodates?: number;
  address?: { full?: string; street?: string };
  wifiName?: string;
  wifiPassword?: string;
  defaultCheckInTime?: string;
  defaultCheckOutTime?: string;
  integrations?: { platform?: string; externalUrl?: string }[];
  pictures?: { original?: string; thumbnail?: string }[];
};

export type Diferenca = { campo: string; memo: string; guesty: string };

export const norm = (s: string | null | undefined) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** "Copa 147 - SC 02" -> "copa 147"; Guesty "72" -> "copa 72"; "Leme 06" -> "leme 6". */
export function chave(apelido: string | null | undefined) {
  const s = norm(apelido);
  if (/^\d+$/.test(s)) return `copa ${parseInt(s, 10)}`;
  const m = s.match(/^([a-z][a-z ]*?)\s*0*(\d+)/);
  return m ? `${m[1]!.trim()} ${parseInt(m[2]!, 10)}` : s;
}

/** Links each Memo accommodation to a Guesty listing: saved guesty_id first, else matching nickname (active listings win). */
export function vincular(memo: MemoAcomodacao[], guesty: GuestyListing[]) {
  const porId = new Map(guesty.map((g) => [g._id, g]));
  const porChave = new Map<string, GuestyListing>();
  for (const g of [...guesty].sort((a, b) => Number(a.active ?? false) - Number(b.active ?? false))) porChave.set(chave(g.nickname), g);
  return memo.map((m) => ({ memo: m, guesty: (m.guesty_id ? porId.get(m.guesty_id) : porChave.get(chave(m.apelido))) ?? null }));
}

const IGNORAR = new Set(["rua", "r", "avenida", "av", "travessa", "tv", "estrada", "de", "da", "do", "das", "dos", "e", "n", "no", "nº", "o"]);
const tokens = (s: string) => norm(s).replace(/[^a-z0-9 ]/g, " ").split(" ").filter((t) => t && !IGNORAR.has(t));
const apto = (s: string) => norm(s).match(/\b(?:apto|apartamento|apt|ap)\.?\s*(\d+)/)?.[1] ?? null;
const horas = (s: string | null | undefined) =>
  [...(s ?? "").matchAll(/(\d{1,2})(?:[:h](\d{2}))?\s*h?/gi)].map((m) => `${m[1]!.padStart(2, "0")}:${m[2] ?? "00"}`);
const quarto = (u: string | null | undefined) => u?.match(/rooms\/(\d+)/)?.[1] ?? null;

export function diferencas(m: MemoAcomodacao, g: GuestyListing): Diferenca[] {
  const out: Diferenca[] = [];

  if (g.active === false) out.push({ campo: "Status", memo: "Ativa", guesty: "Inativa" });

  const nFotos = g.pictures?.length ?? 0;
  if (nFotos !== m.fotos.length) out.push({ campo: "Fotos", memo: `${m.fotos.length} foto(s)`, guesty: `${nFotos} foto(s)` });

  const hm = parseInt(m.guests ?? "", 10);
  if (g.accommodates && !Number.isNaN(hm) && hm !== g.accommodates)
    out.push({ campo: "Hóspedes", memo: String(hm), guesty: String(g.accommodates) });

  const full = g.address?.full ?? "";
  if (g.address?.street && m.endereco) {
    const t = new Set(tokens(m.endereco));
    const ruaDif = tokens(g.address.street).some((x) => !t.has(x));
    const am = apto(m.endereco);
    const ag = apto(full);
    if (ruaDif || (am && ag && am !== ag)) out.push({ campo: "Endereço", memo: m.endereco, guesty: full || g.address.street });
  }

  if (g.wifiName || g.wifiPassword) {
    const w = m.wifi ?? "";
    const nomeOk = !g.wifiName || norm(w).includes(norm(g.wifiName));
    const senhaOk = !g.wifiPassword || w.includes(g.wifiPassword);
    if (!nomeOk || !senhaOk)
      out.push({ campo: "Wi-Fi", memo: w.trim() || "—", guesty: `${g.wifiName ?? ""} / ${g.wifiPassword ?? ""}` });
  }

  const hs = horas(m.in_out);
  if (g.defaultCheckInTime && g.defaultCheckOutTime && hs.length >= 2) {
    if (hs[0] !== g.defaultCheckInTime || hs[hs.length - 1] !== g.defaultCheckOutTime)
      out.push({ campo: "Check-in / out", memo: m.in_out ?? "", guesty: `${g.defaultCheckInTime} / ${g.defaultCheckOutTime}` });
  }

  const rg = quarto(g.integrations?.find((i) => i.platform?.startsWith("airbnb"))?.externalUrl);
  const rm = quarto(m.link_airbnb);
  if (rg && rm && rg !== rm) out.push({ campo: "Link Airbnb", memo: m.link_airbnb ?? "", guesty: `airbnb.com/rooms/${rg}` });

  return out;
}
