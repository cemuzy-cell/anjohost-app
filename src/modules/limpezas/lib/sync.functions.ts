import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/modules/limpezas/integrations/supabase/auth-middleware";
import { runSync } from "./sync.server";

export const syncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const r = (roles ?? []).map((x) => x.role);
    if (r.includes("supervisor")) return runSync({});
    if (r.includes("client")) {
      const { data: p } = await supabase.from("profiles").select("company_id").eq("id", userId).single();
      if (!p?.company_id) throw new Error("Sua conta não está ligada a uma empresa.");
      return runSync({ companyId: p.company_id });
    }
    throw new Error("Sem permissão");
  });

export const importListings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { companyId?: string | null }) => ({ companyId: d?.companyId ?? null }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { importGuestyListings } = await import("./sync.server");
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const r = (roles ?? []).map((x) => x.role);
    let companyId: string | null = null;
    if (r.includes("supervisor")) companyId = data.companyId;
    else if (r.includes("client")) {
      const { data: p } = await supabase.from("profiles").select("company_id").eq("id", userId).single();
      companyId = p?.company_id ?? null;
    } else throw new Error("Sem permissão");
    if (!companyId) throw new Error("Escolha a empresa.");
    const res = await importGuestyListings(companyId);
    const sync = await runSync({ companyId });
    return { ...res, cleanings: sync.created };
  });
