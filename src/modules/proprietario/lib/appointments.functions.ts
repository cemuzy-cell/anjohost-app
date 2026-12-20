import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/modules/proprietario/integrations/supabase/auth-middleware";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const bookAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ slotId: z.string().uuid(), propertyId: z.string().uuid().nullable(), subject: z.string().max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("book_appointment_slot", { _slot: data.slotId, _property: data.propertyId as Any, _subject: data.subject });
    if (error) throw new Error(error.message);
    const { data: slot } = await context.supabase.from("appointment_slots").select("*").eq("id", data.slotId).maybeSingle();
    if (slot && slot.booked_by === context.userId) await (await import("@/modules/proprietario/lib/appointments-notify.server")).notifyTeam(context, slot as Any, "booked");
    return { ok: true };
  });

export const cancelAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ slotId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: before } = await context.supabase.from("appointment_slots").select("*").eq("id", data.slotId).maybeSingle();
    const { error } = await context.supabase.rpc("cancel_appointment_booking", { _slot: data.slotId });
    if (error) throw new Error(error.message);
    if (before && before.booked_by === context.userId) await (await import("@/modules/proprietario/lib/appointments-notify.server")).notifyTeam(context, before as Any, "canceled");
    return { ok: true };
  });
