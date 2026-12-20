import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/rh/integrations/supabase/auth-middleware";

const schema = z.object({
  newEmail: z.string().trim().toLowerCase().email().max(255),
  currentPassword: z.string().min(1).max(72),
});

// Changes the caller's own login e-mail after re-checking their current password.
export const changeOwnEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    const currentEmail = (context.claims as { email?: string }).email ?? "";
    if (!currentEmail) throw new Error("Sessão inválida.");
    if (currentEmail.toLowerCase() === data.newEmail) throw new Error("Este já é o seu e-mail.");

    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const verifier = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const check = await verifier.auth.signInWithPassword({ email: currentEmail, password: data.currentPassword });
    if (check.error || check.data.user?.id !== context.userId) throw new Error("Senha atual incorreta.");
    await verifier.auth.signOut().catch(() => {});

    const { supabaseAdmin } = await import("@/modules/rh/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      email: data.newEmail,
      email_confirm: true,
    });
    if (error) {
      const msg = error.message.toLowerCase();
      throw new Error(msg.includes("already") || msg.includes("exists") ? "Este e-mail já está em uso." : "Não foi possível alterar o e-mail.");
    }
    await supabaseAdmin.from("profiles").update({ email: data.newEmail }).eq("id", context.userId);
    return { email: data.newEmail };
  });
