import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Roda o preço automático agora, só para o cliente atual. */
export const rodarPrecoAuto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const sb = context.supabase as unknown as { rpc: (f: string) => Promise<{ data: unknown }> };
      const { data: cliente } = await sb.rpc("cliente_atual");
      if (!cliente) return { ok: false as const, error: "Escolha um cliente antes de rodar." };
      const { precoAutoCliente } = await import("./preco-auto.server");
      const r = await precoAutoCliente(String(cliente));
      return { ok: true as const, ...r };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  });
