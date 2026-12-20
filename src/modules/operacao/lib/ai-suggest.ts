// Client-safe shared definitions for AI text suggestions.

export type AiField =
  | "title"
  | "description"
  | "result"
  | "pending"
  | "note"
  | "handover"
  | "handover_note";

export type AiMode = "write" | "complete";

export const AI_FIELDS: AiField[] = [
  "title",
  "description",
  "result",
  "pending",
  "note",
  "handover",
  "handover_note",
];

/** Minimum typed characters before automatic suggestions start. */
export const AUTOCOMPLETE_MIN_CHARS = 8;
/** Pause (ms) after the last keystroke before asking for a suggestion. */
export const AUTOCOMPLETE_DELAY_MS = 1100;

/** Joins typed text with a continuation, fixing the space between them. */
export function joinSuggestion(text: string, continuation: string) {
  const c = continuation.replace(/^\s+/, "");
  if (!c) return text;
  if (!text || /\s$/.test(text) || /^[.,;:!?)\]]/.test(c)) return text + c;
  return `${text} ${c}`;
}
