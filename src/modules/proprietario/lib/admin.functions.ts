import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

async function assertAdmin(context: { supabase: Any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Acesso restrito ao master");
}

async function assertStaff(context: { supabase: Any; userId: string }) {
  const { data } = await context.supabase.rpc("is_staff", { _uid: context.userId });
  if (!data) throw new Error("Acesso restrito à equipe Anjo Host");
}

export const createTeamUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().email(), password: z.string().min(6), full_name: z.string().min(1), role: z.enum(["supervisor", "finance", "admin"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.full_name },
    });
    if (error || !u.user) throw new Error(error?.message ?? "Erro ao criar usuário");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", u.user.id);
    const { error: e2 } = await supabaseAdmin.from("user_roles").insert({ user_id: u.user.id, role: data.role as Any });
    if (e2) throw new Error(e2.message);
    return { id: u.user.id };
  });

export const createOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().email(), password: z.string().min(6), full_name: z.string().min(1), property_ids: z.array(z.string().uuid()) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.full_name },
    });
    if (error || !u.user) throw new Error(error?.message ?? "Erro ao criar usuário");
    if (data.property_ids.length) {
      const { error: e2 } = await supabaseAdmin.from("properties").update({ owner_id: u.user.id }).in("id", data.property_ids);
      if (e2) throw new Error(e2.message);
      await supabaseAdmin.from("property_owners").upsert(data.property_ids.map((property_id) => ({ property_id, user_id: u.user!.id })), { onConflict: "property_id,user_id" });
    }
    return { id: u.user.id };
  });

export const importCanalListings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const domain = process.env["CANAL_DOMAIN"];
    const id = process.env["CANAL_CLIENT_ID"];
    const secret = process.env["CANAL_CLIENT_SECRET"];
    if (!domain || !id || !secret) throw new Error("Credenciais do canal não configuradas");
    const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const auth = "Basic " + btoa(`${id}:${secret}`);
    const all: Any[] = [];
    for (let skip = 0; skip < 2000; skip += 20) {
      const res = await fetch(`https://${host}/external/v1/content/listings?skip=${skip}&limit=20`, { headers: { Authorization: auth, Accept: "application/json" } });
      if (!res.ok) throw new Error(`canal [${res.status}]: ${(await res.text()).slice(0, 300)}`);
      const page = await res.json();
      if (!Array.isArray(page) || page.length === 0) break;
      all.push(...page);
      if (page.length < 20) break;
    }
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin.from("properties").select("id, canal_listing_id");
    let created = 0, updated = 0;
    for (const l of all) {
      const lid = String(l._id);
      const name = l.internalName || l._mstitle?.pt_BR || l._mstitle?.en_US || l.id || lid;
      const otas: Any[] = Array.isArray(l.otaChannels) ? l.otaChannels : [];
      const airbnb = otas.find((o) => String(o.name ?? o.channel ?? "").toLowerCase().includes("airbnb"));
      const row: Any = {
        name,
        neighborhood: l.address?.region ?? l.address?.neighborhood ?? null,
        city: l.address?.city ?? null,
        canal_url: `https://${host}/i/apartment/${l.id ?? lid}`,
      };
      if (l._f_square) row["area_m2"] = Number(l._f_square);
      if (airbnb?.url) row["airbnb_url"] = airbnb.url;
      const pic = l._t_mainImageMeta?.url ?? l._t_imagesMeta?.[0]?.url;
      if (pic) row["photo_url"] = pic;
      const ex = existing?.find((e) => e.canal_listing_id === lid);
      if (ex) { await supabaseAdmin.from("properties").update(row).eq("id", ex.id); updated++; }
      else { await supabaseAdmin.from("properties").insert({ ...row, name, canal_listing_id: lid }); created++; }
    }
    return { total: all.length, created, updated };
  });

export const deleteProperty = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    for (const t of ["reservations", "property_costs", "owner_blocks", "cleaning_reports"] as const) {
      const { error } = await supabaseAdmin.from(t).delete().eq("property_id", data.id);
      if (error) throw new Error(error.message);
    }
    await supabaseAdmin.from("market_occupancy").delete().eq("scope", `prop:${data.id}`);
    const { error } = await supabaseAdmin.from("properties").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    const users: Any[] = [];
    for (let page = 1; page < 50; page++) {
      const { data, error } = await (await import("@/lib/tenant-context.server")).listarUsuariosDoCliente(supabaseAdmin, { page, perPage: 200 });
      if (error) throw new Error(error.message);
      users.push(...data.users);
      if (data.users.length < 200) break;
    }
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role");
    const { data: profs } = await supabaseAdmin.from("profiles").select("id, full_name");
    return users.map((u) => ({
      id: u.id as string, email: (u.email ?? "") as string,
      full_name: (profs?.find((p) => p.id === u.id)?.full_name ?? "") as string,
      roles: (roles ?? []).filter((r) => r.user_id === u.id).map((r) => String(r.role)),
      created_at: u.created_at as string, last_sign_in_at: (u.last_sign_in_at ?? null) as string | null,
    })).sort((a, b) => (b.last_sign_in_at ?? "").localeCompare(a.last_sign_in_at ?? ""));
  });

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.id === context.userId) throw new Error("Você não pode excluir o seu próprio acesso");
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    await supabaseAdmin.from("property_owners").delete().eq("user_id", data.id);
    await supabaseAdmin.from("properties").update({ owner_id: null }).eq("owner_id", data.id);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
    await supabaseAdmin.from("profiles").delete().eq("id", data.id);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), password: z.string().min(6) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.id, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), role: z.enum(["owner", "supervisor", "finance", "admin"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.id === context.userId && data.role !== "admin") throw new Error("Você não pode tirar o seu próprio acesso master");
    const { supabaseAdmin } = await import("@/modules/proprietario/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.role as Any });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
