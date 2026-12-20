// Pure rules for AI reply suggestions: matching an apartment across AnjoHost apps
// and deciding which apartment fields may reach the AI. Covered by src/test/suggest-context.test.ts.

export function normalize(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function containsWords(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Picks the item whose names best match the conversation's listing name, falling back
 * to names mentioned in the recent messages. Returns null when nothing matches.
 * Score: exact name = 3, listing contains the name (or vice-versa) = 2, mentioned in text = 1.
 */
export function bestMatch<T>(
  target: string | null | undefined,
  items: T[],
  names: (item: T) => Array<string | null | undefined>,
  mentionedText = "",
): T | null {
  const t = normalize(target);
  const hay = normalize(mentionedText);
  let best: T | null = null;
  let bestScore = 0;
  for (const item of items) {
    let score = 0;
    for (const raw of names(item)) {
      const n = normalize(raw);
      if (n.length < 2) continue;
      if (t && n === t) score = Math.max(score, 3);
      else if (t && (containsWords(t, n) || containsWords(n, t)) && Math.min(n.length, t.length) >= 3)
        score = Math.max(score, 2);
      else if (hay && n.length >= 4 && containsWords(hay, n)) score = Math.max(score, 1);
    }
    if (score > bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
}

/** AnjoHost Memo fields that may be shown to the AI, with their labels. Order matters for the prompt. */
export const MEMO_GUEST_FIELDS: Array<[string, string]> = [
  ["apelido", "Apelido"],
  ["nome", "Nome"],
  ["predio", "Prédio"],
  ["bairro", "Bairro"],
  ["endereco", "Endereço"],
  ["guests", "Capacidade"],
  ["tipo_cama", "Camas"],
  ["in_out", "Check-in / check-out"],
  ["portaria", "Portaria"],
  ["wifi", "Wi-Fi"],
  ["infos", "Informações gerais"],
  ["texto_automatico", "Mensagem padrão"],
  ["documento", "Documento exigido"],
  ["doc_para_quem", "Documento: enviar para"],
  ["doc_por_onde", "Documento: enviar por"],
  ["doc_checkin", "Documento: prazo/check-in"],
  ["link_airbnb", "Link Airbnb"],
  ["link_booking", "Link Booking"],
  ["link_anjohost", "Link Anjo Host"],
];

/** Owner name is useful only when talking to owners; never shown for guest conversations. */
export const MEMO_OWNER_ONLY_FIELDS: Array<[string, string]> = [["proprietario", "Proprietário"]];

/**
 * Access info the AI may suggest to a guest, only on the check-in day (see accessAllowed).
 * The master password, the password pattern, owner phone and WhatsApp group are never sent.
 */
export const MEMO_ACCESS_FIELDS: Array<[string, string]> = [
  ["senha_usuario", "Senha da fechadura"],
  ["texto_liberado", "Texto de acomodação liberada"],
];

/** Today's date (YYYY-MM-DD) in São Paulo time. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Door password and access text may go to the AI only in guest conversations,
 * and only on the reservation's check-in day (São Paulo time).
 */
export function accessAllowed(channel: string, checkIn: string | null | undefined, now: Date = new Date()): boolean {
  if (channel === "whatsapp_proprietario") return false;
  if (!checkIn) return false;
  return checkIn.slice(0, 10) === todayInSaoPaulo(now);
}

/**
 * Turns a AnjoHost Memo apartment into labelled lines for the AI.
 * The door password and access text are included only when `withAccess` is true;
 * the master password, password pattern, owner phone and WhatsApp group never are.
 */
export function memoFacts(row: Record<string, unknown>, forOwner: boolean, withAccess = false): string[] {
  const fields = [
    ...MEMO_GUEST_FIELDS,
    ...(forOwner ? MEMO_OWNER_ONLY_FIELDS : []),
    ...(withAccess && !forOwner ? MEMO_ACCESS_FIELDS : []),
  ];
  const out: string[] = [];
  for (const [key, label] of fields) {
    const v = row[key];
    if (typeof v === "string" && v.trim()) out.push(`${label}: ${v.trim().slice(0, 1200)}`);
    else if (typeof v === "number") out.push(`${label}: ${v}`);
  }
  return out;
}

/** How each connected AnjoHost app contributed to a suggestion (shown as badges). */
export type SourceStatus = {
  key: "memo" | "invest";
  label: string;
  status: "ok" | "sem_dados" | "nao_conectado" | "erro";
  detail: string;
};

/** A team instruction for the AI: in this situation, answer this way. */
export type Training = {
  id: string;
  situation: string;
  guidance: string;
  example_reply: string | null;
  audience: "todos" | "hospede" | "proprietario";
  active: boolean;
};

export const TRAINING_AUDIENCES: Array<{ id: Training["audience"]; label: string }> = [
  { id: "todos", label: "Todos os contatos" },
  { id: "hospede", label: "Só hóspedes" },
  { id: "proprietario", label: "Só proprietários" },
];

/** Active trainings that apply to this channel: owner chats get "proprietario", every other tab gets "hospede". */
export function trainingsFor(channel: string, list: Training[]): Training[] {
  const who = channel === "whatsapp_proprietario" ? "proprietario" : "hospede";
  return list.filter((t) => t.active && t.situation.trim() && (t.audience === "todos" || t.audience === who));
}

/** Numbered prompt block (T1, T2…) so the AI can tell which trainings it followed. */
export function trainingsPrompt(list: Training[], maxChars = 12000): string {
  let out = "";
  list.forEach((t, i) => {
    const block = [
      `T${i + 1}. SITUAÇÃO: ${t.situation.trim().slice(0, 600)}`,
      t.guidance.trim() && `   COMO RESPONDER: ${t.guidance.trim().slice(0, 1500)}`,
      t.example_reply?.trim() && `   EXEMPLO DE RESPOSTA: ${t.example_reply.trim().slice(0, 1500)}`,
    ]
      .filter(Boolean)
      .join("\n");
    if (out.length + block.length + 2 <= maxChars) out += (out ? "\n\n" : "") + block;
  });
  return out;
}
