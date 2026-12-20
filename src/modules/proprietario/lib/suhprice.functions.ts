import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

export const refreshSuhpriceNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Acesso restrito ao master");
    const { refreshSuhprice } = await import("./suhprice.server");
    return refreshSuhprice(true);
  });
