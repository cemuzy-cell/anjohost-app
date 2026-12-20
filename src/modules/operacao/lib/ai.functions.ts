import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/operacao/integrations/supabase/auth-middleware";
import { AI_FIELDS, type AiField } from "@/modules/operacao/lib/ai-suggest";

const schema = z.object({
  mode: z.enum(["write", "complete"]),
  field: z.enum(AI_FIELDS as [AiField, ...AiField[]]),
  text: z.string().max(4000),
  context: z.string().max(4000),
});

/** AI text suggestion for the team's form fields; only staff with a role may call it. */
export const suggestFieldText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: staff } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (!staff) return { ok: false as const, error: "Sem acesso." };
    const { suggestText } = await import("@/modules/operacao/lib/ai.server");
    return suggestText(data);
  });
