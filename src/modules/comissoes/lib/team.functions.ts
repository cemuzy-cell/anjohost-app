import { authErrorMessage } from "@/modules/comissoes/lib/auth-errors";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/comissoes/integrations/supabase/auth-middleware";
import { z } from "zod";

const input = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  role: z.enum(["operador", "closer", "supervisor", "master"]),
});

/** Master creates any role; Supervisor creates only Operador. */
export const createTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }) => {
    const { data: isMaster } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "master" });
    const { data: isSup } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "supervisor" });
    if (!isMaster && !isSup) throw new Error("Sem permissão para criar acessos.");
    if (!isMaster && !["operador", "closer"].includes(data.role)) throw new Error("Supervisores só podem criar Operadores e Closers.");

    const { supabaseAdmin } = await import("@/modules/comissoes/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error || !created.user) throw new Error(error ? authErrorMessage(error) : "Erro ao criar usuário");
    if (data.role !== "operador") {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", created.user.id);
      const ins = await supabaseAdmin.from("user_roles").insert({ user_id: created.user.id, role: data.role });
      if (ins.error) throw new Error(ins.error.message);
    }
    return { id: created.user.id };
  });

const pwInput = z.object({
  user_id: z.string().uuid(),
  password: z.string().min(6).max(72),
});

/** Only the Master can set a new password for any team member. */
export const setMemberPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => pwInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: isMaster } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "master" });
    const { canChangeOthersPassword } = await import("@/modules/comissoes/lib/permissions");
    if (!canChangeOthersPassword(isMaster ? "master" : null)) throw new Error("Somente o Master pode alterar senhas.");

    const { supabaseAdmin } = await import("@/modules/comissoes/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.user_id, { password: data.password });
    if (error) throw new Error(authErrorMessage(error));
    return { ok: true };
  });
