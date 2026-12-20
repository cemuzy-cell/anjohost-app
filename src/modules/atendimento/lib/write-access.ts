import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/atendimento/integrations/supabase/auth-middleware";
import { canMutate, levelOf } from "@/modules/atendimento/lib/access-levels";

/** Re-check stored roles on every request, before privileged writes or external side effects. */
export const requireWriteAccess = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ context, next }) => {
    const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (error || !data?.length) throw new Error("Não foi possível confirmar sua permissão de alteração.");
    if (!canMutate(levelOf(data.map((r) => r.role)))) {
      throw new Error("Acesso Demo: somente visualização. Alterações e envios não são permitidos.");
    }
    return next();
  });