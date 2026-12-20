/**
 * Guest phones from Guesty come with the country code, usually digits only
 * ("5521987654321") and sometimes with "+", spaces or dashes. Stored as "+<digits>".
 */
export function normalizeGuestPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return `+${digits}`;
}

/** First usable phone from Guesty's guest.phone / guest.phones. */
export function pickGuestPhone(phone: unknown, phones: unknown): string | null {
  const list = [phone, ...(Array.isArray(phones) ? phones : [])];
  for (const p of list) {
    const value = typeof p === "string" ? p : (p as { phone?: unknown } | null)?.phone;
    const n = normalizeGuestPhone(value);
    if (n) return n;
  }
  return null;
}

/** "+55 21 98765-4321" for Brazil; other countries keep "+<digits>". */
export function formatPhone(phone: string) {
  const d = phone.replace(/\D/g, "");
  const br = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d);
  if (br) return `+55 ${br[1]} ${br[2]}-${br[3]}`;
  return `+${d}`;
}

export function whatsAppLink(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}
