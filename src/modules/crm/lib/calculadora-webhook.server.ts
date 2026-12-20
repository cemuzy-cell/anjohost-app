import { createHmac, timingSafeEqual } from "node:crypto";
import { calculadoraContatoSchema, calculadoraLead } from "./calculadora";

type SaveLead = (lead: ReturnType<typeof calculadoraLead>) => Promise<void>;
const reply = (status: number, ok: boolean) => Response.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

export async function receberCalculadora(request: Request, secret: string | undefined, save: SaveLead, now = Date.now()) {
  if (!secret) return reply(503, false);
  const timestamp = request.headers.get("x-calculadora-timestamp") ?? "";
  const signature = request.headers.get("x-calculadora-signature") ?? "";
  if (!/^\d{10}$/.test(timestamp) || Math.abs(now - Number(timestamp) * 1000) > 300_000 || !/^sha256=[a-f0-9]{64}$/.test(signature)) return reply(401, false);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply(415, false);
  const reader = request.body?.getReader();
  if (!reader) return reply(400, false);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16_384) { await reader.cancel(); return reply(413, false); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const body = new TextDecoder().decode(bytes);
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  const received = Buffer.from(signature.slice(7), "hex");
  if (!timingSafeEqual(expected, received)) return reply(401, false);
  let input: unknown;
  try { input = JSON.parse(body); } catch { return reply(400, false); }
  const parsed = calculadoraContatoSchema.safeParse(input);
  if (!parsed.success) return reply(400, false);
  try { await save(calculadoraLead(parsed.data)); } catch { return reply(503, false); }
  return reply(200, true);
}