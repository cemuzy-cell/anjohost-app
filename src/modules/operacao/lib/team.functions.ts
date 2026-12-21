import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/modules/operacao/integrations/supabase/types";
import { requireSupabaseAuth } from "@/modules/operacao/integrations/supabase/auth-middleware";
import { canManageRole, isFrontline, isValidWorkHours, type AppRole } from "@/modules/operacao/lib/constants";

const accountSchema = z.object({
  fullName: z.string().trim().min(2, "Informe o nome").max(100),
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(255),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres").max(72),
  role: z.enum(["master", "supervisor", "operador", "estagiario"]),
  team: z.enum(["centro", "copacabana"]).nullable(),
  workStart: z.number().int().nullable(),
  workEnd: z.number().int().nullable(),
}).refine((v) => isValidWorkHours(v.workStart, v.workEnd), {
  message: "Horário intermediário deve ficar entre 08h e 22h",
});

export type CreateAccountInput = z.infer<typeof accountSchema>;
export type CreateAccountResult = { ok: true } | { ok: false; error: string };

async function roleOf(db: SupabaseClient<Database>, userId: string): Promise<AppRole | null> {
  const { data } = await db.from("user_roles").select("role").eq("user_id", userId);
  const ORDEM = ["master", "supervisor", "admin", "gestor", "operador", "operator", "estagiario"];
  const roles = ((data ?? []) as { role: AppRole }[]).map((r) => r.role);
  return [...roles].sort((a, b) => (ORDEM.indexOf(a) + 99) % 99 - (ORDEM.indexOf(b) + 99) % 99)[0] ?? null;
}

function authErrorMessage(msg: string, fallback: string) {
  if (/already|registered|exists/i.test(msg)) return "Já existe uma conta com este e-mail.";
  if (/weak|pwned|password/i.test(msg)) return "Senha fraca ou muito comum. Escolha outra.";
  if (/email/i.test(msg)) return "E-mail inválido.";
  return fallback;
}

/** Master creates any access; Supervisors create operators and interns only. Public sign-up is disabled. */
export const createTeamAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => accountSchema.parse(input))
  .handler(async ({ data, context }): Promise<CreateAccountResult> => {
    const callerRole = await roleOf(context.supabase, context.userId);
    if (!canManageRole(callerRole, data.role)) {
      return {
        ok: false,
        error:
          callerRole === "supervisor"
            ? "Supervisores só podem criar operadores e estagiários."
            : "Apenas Master e Supervisores podem criar acessos.",
      };
    }

    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error || !created.user) {
      const msg = error?.message ?? "";
      console.error("createUser failed:", msg);
      return { ok: false, error: authErrorMessage(msg, "Não foi possível criar o acesso.") };
    }

    // Role is written as the caller (RLS applies).
    const { error: roleError } = await context.supabase.from("user_roles").upsert(
      {
        user_id: created.user.id,
        role: data.role,
        team: isFrontline(data.role) ? data.team : null,
        work_start: data.workStart,
        work_end: data.workEnd,
      },
      { onConflict: "user_id,role" },
    );
    if (roleError) {
      console.error("role insert failed:", roleError.message);
      return { ok: false, error: "Conta criada, mas o perfil de acesso não foi salvo. Defina na lista." };
    }
    return { ok: true };
  });

const updateSchema = z
  .object({
    userId: z.string().uuid(),
    fullName: z.string().trim().min(2, "Informe o nome").max(100).optional(),
    email: z.string().trim().toLowerCase().email("E-mail inválido").max(255).optional(),
    password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres").max(72).optional(),
  })
  .refine((v) => v.fullName || v.email || v.password, { message: "Nada para alterar." });

export type UpdateAccountInput = z.infer<typeof updateSchema>;

/** Change someone's name, login e-mail or password. Master: anyone; Supervisor: operators and interns. */
export const updateTeamAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateSchema.parse(input))
  .handler(async ({ data, context }): Promise<CreateAccountResult> => {
    if (data.userId === context.userId) {
      return { ok: false, error: "Para a sua própria conta, use “Trocar minha senha”." };
    }
    const [callerRole, targetRole] = await Promise.all([
      roleOf(context.supabase, context.userId),
      roleOf(context.supabase, data.userId),
    ]);
    if (!canManageRole(callerRole, targetRole)) {
      return {
        ok: false,
        error:
          callerRole === "supervisor"
            ? "Supervisores só podem alterar operadores e estagiários."
            : "Sem permissão para alterar este acesso.",
      };
    }

    const { supabaseAdmin } = await import("@/modules/operacao/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ...(data.email ? { email: data.email, email_confirm: true } : {}),
      ...(data.password ? { password: data.password } : {}),
      ...(data.fullName ? { user_metadata: { full_name: data.fullName } } : {}),
    });
    if (error) {
      console.error("updateUserById failed:", error.message);
      return { ok: false, error: authErrorMessage(error.message, "Não foi possível salvar as alterações.") };
    }

    if (data.email || data.fullName) {
      const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .update({
          ...(data.email ? { email: data.email } : {}),
          ...(data.fullName ? { full_name: data.fullName } : {}),
        })
        .eq("id", data.userId);
      if (profileError) console.error("profile update failed:", profileError.message);
    }
    return { ok: true };
  });
