import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/rh/integrations/supabase/auth-middleware";

const hhmm = z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("").transform(() => undefined));

const schema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  cargo: z.string().trim().max(120).optional(),
  recordId: z.string().uuid().optional(),
  role: z.enum(["funcionario", "gestor", "rh"]),
  jornada: z
    .object({
      entrada: hhmm,
      saida_intervalo: hhmm,
      volta_intervalo: hhmm,
      saida: hhmm,
      dias: z.string().trim().max(120).optional(),
    })
    .optional(),
});

export const createEmployee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    const [{ data: isMaster }, { data: isRH }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "master" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "rh" }),
    ]);
    if (!isMaster && !isRH) throw new Error("Apenas master ou supervisor podem criar usuários.");
    if (!isMaster && data.role === "rh") throw new Error("Apenas o master pode criar supervisores.");
    const { supabaseAdmin } = await import("@/modules/rh/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error || !created.user) throw new Error(error?.message.includes("already") ? "E-mail já cadastrado." : "Erro ao criar usuário.");
    const id = created.user.id;
    await vincular(context, id, false);
    if (data.cargo) await supabaseAdmin.from("profiles").update({ cargo: data.cargo }).eq("id", id);
    if (data.role !== "funcionario") {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", id);
      await supabaseAdmin.from("user_roles").insert({ user_id: id, role: data.role });
    }
    const j = data.jornada ?? {};
    const jornada = {
      ...(j.entrada ? { jornada_entrada: j.entrada } : {}),
      ...(j.saida_intervalo ? { jornada_saida_intervalo: j.saida_intervalo } : {}),
      ...(j.volta_intervalo ? { jornada_volta_intervalo: j.volta_intervalo } : {}),
      ...(j.saida ? { jornada_saida: j.saida } : {}),
      ...(j.dias ? { jornada_dias: j.dias } : {}),
    };
    let recordId = data.recordId;
    if (recordId) {
      await supabaseAdmin.from("employee_records").update({ user_id: id, ...jornada }).eq("id", recordId).is("user_id", null);
    } else {
      const { data: rec } = await supabaseAdmin.from("employee_records").insert({ user_id: id, full_name: data.fullName, cargo: data.cargo ?? null, ...jornada }).select("id").single();
      recordId = rec?.id;
    }
    return { id, recordId: recordId as string };
  });

/** Inclui a pessoa recem-criada na equipe do cliente atual (tabela ah_membros). */
async function vincular(context: { supabase: unknown }, userId: string, admin: boolean) {
  const { error } = await (context.supabase as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }> })
    .rpc("vincular_membro", { _user: userId, _papel: admin ? "admin" : "membro" });
  if (error) throw new Error("Conta criada, mas não foi possível incluir na equipe: " + error.message);
}
