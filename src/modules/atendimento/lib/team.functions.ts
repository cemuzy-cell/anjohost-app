// Creating team accounts and changing levels. Rules live in src/lib/access-levels.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireWriteAccess } from "@/modules/atendimento/lib/write-access";
import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import { canChangeLevel, canCreate, canEditCredentials, levelOf, rolesFor, type Level } from "@/modules/atendimento/lib/access-levels";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };
const levelSchema = z.enum(["master", "supervisao", "operador", "demo"]);

async function levelOfUser(ctx: Ctx, userId: string): Promise<Level> {
  const { data, error } = await ctx.supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  return levelOf((data ?? []).map((r) => r.role));
}

async function actorLevel(ctx: Ctx): Promise<Level> {
  const { data: approved } = await ctx.supabase.rpc("is_approved", { _user_id: ctx.userId });
  if (!approved) throw new Error("Seu acesso ainda não foi aprovado.");
  return levelOfUser(ctx, ctx.userId);
}

export const createTeamMember = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { fullName: string; email: string; password: string; level: Level }) =>
    z
      .object({
        fullName: z.string().trim().min(2, "Informe o nome").max(120),
        email: z.string().trim().toLowerCase().email("E-mail inválido").max(200),
        password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(72),
        level: levelSchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const actor = await actorLevel(context);
    if (!canCreate(actor, data.level)) {
      return { ok: false as const, error: "Seu nível não permite cadastrar esse tipo de acesso." };
    }
    const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error || !created.user) {
      const msg = error?.message ?? "";
      if (/already|registered|exists/i.test(msg)) return { ok: false as const, error: "Já existe uma conta com esse e-mail." };
      if (/password/i.test(msg)) return { ok: false as const, error: "Senha fraca ou muito comum. Escolha outra." };
      console.error("createTeamMember:", msg);
      return { ok: false as const, error: "Não foi possível criar a conta. Tente de novo." };
    }
    const id = created.user.id;
    await vincular(context, id, false);
    // Keep the account unapproved until its final roles are in place.
    const [{ error: pErr }, { error: rErr }] = await Promise.all([
      supabaseAdmin.from("profiles").update({ full_name: data.fullName }).eq("id", id),
      supabaseAdmin
        .from("user_roles")
        .upsert(rolesFor(data.level).map((role) => ({ user_id: id, role })), { onConflict: "user_id,role", ignoreDuplicates: true }),
    ]);
    if (pErr || rErr) {
      console.error("createTeamMember setup:", pErr?.message, rErr?.message);
      await supabaseAdmin.auth.admin.deleteUser(id);
      return { ok: false as const, error: "Não foi possível concluir o cadastro. Tente de novo." };
    }
    const unwanted = ["master", "admin", "atendente", "demo"] as const;
    const drop = unwanted.filter((role) => !rolesFor(data.level).includes(role));
    const { error: cleanupError } = await supabaseAdmin.from("user_roles").delete().eq("user_id", id).in("role", drop);
    if (cleanupError) {
      await supabaseAdmin.auth.admin.deleteUser(id);
      return { ok: false as const, error: "Não foi possível definir as permissões da conta." };
    }
    const { error: approvalError } = await supabaseAdmin.from("profiles").update({ approved: true }).eq("id", id);
    if (approvalError) {
      await supabaseAdmin.auth.admin.deleteUser(id);
      return { ok: false as const, error: "Não foi possível liberar a conta." };
    }
    return { ok: true as const, id };
  });

export const setTeamMemberLevel = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { userId: string; level: Level }) =>
    z.object({ userId: z.string().uuid(), level: levelSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const actor = await actorLevel(context);
    const current = await levelOfUser(context, data.userId);
    if (!canChangeLevel(actor, current, data.userId === context.userId)) {
      return { ok: false as const, error: "Só o Master pode mudar o nível, e um Master não pode ser rebaixado." };
    }
    if (current === data.level) return { ok: true as const };
    const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
    const wanted = rolesFor(data.level);
    const { error: insErr } = await supabaseAdmin
      .from("user_roles")
      .upsert(wanted.map((role) => ({ user_id: data.userId, role })), { onConflict: "user_id,role", ignoreDuplicates: true });
    if (insErr) return { ok: false as const, error: insErr.message };
    const allRoles = ["master", "admin", "atendente", "demo"] as const;
    const drop = allRoles.filter((r) => !wanted.includes(r));
    if (drop.length) {
      const { error: delErr } = await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId).in("role", drop);
      if (delErr) return { ok: false as const, error: delErr.message };
    }
    return { ok: true as const };
  });

export const updateTeamMemberCredentials = createServerFn({ method: "POST" })
  .middleware([requireWriteAccess])
  .inputValidator((input: { userId: string; email?: string; password?: string }) =>
    z
      .object({
        userId: z.string().uuid(),
        email: z.string().trim().toLowerCase().email("E-mail inválido").max(200).optional(),
        password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(72).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!data.email && !data.password) return { ok: false as const, error: "Informe o novo e-mail ou a nova senha." };
    const actor = await actorLevel(context);
    const target = await levelOfUser(context, data.userId);
    if (!canEditCredentials(actor, target, data.userId === context.userId)) {
      return {
        ok: false as const,
        error: "Seu nível não permite alterar o acesso dessa pessoa. Supervisão altera só Operadores, e ninguém altera um Master.",
      };
    }
    const { supabaseAdmin } = await import("@/modules/atendimento/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ...(data.email ? { email: data.email, email_confirm: true } : {}),
      ...(data.password ? { password: data.password } : {}),
    });
    if (error) {
      const msg = error.message ?? "";
      if (/already|registered|exists/i.test(msg)) return { ok: false as const, error: "Já existe uma conta com esse e-mail." };
      if (/password/i.test(msg)) return { ok: false as const, error: "Senha fraca ou muito comum. Escolha outra." };
      console.error("updateTeamMemberCredentials:", msg);
      return { ok: false as const, error: "Não foi possível alterar o acesso. Tente de novo." };
    }
    if (data.email) {
      const { error: pErr } = await supabaseAdmin.from("profiles").update({ email: data.email }).eq("id", data.userId);
      if (pErr) console.error("updateTeamMemberCredentials profile:", pErr.message);
    }
    return { ok: true as const };
  });

/** Inclui a pessoa recem-criada na equipe do cliente atual (tabela ah_membros). */
async function vincular(context: { supabase: unknown }, userId: string, admin: boolean) {
  const { error } = await (context.supabase as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> })
    .rpc("vincular_membro", { _user: userId, _papel: admin ? "admin" : "membro" });
  if (error) throw new Error("Conta criada, mas não foi possível incluir na equipe: " + error.message);
}
