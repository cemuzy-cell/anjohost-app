import { SERVICES, fmtDay, fmtTime, notifyRecipients, type Service } from "@/modules/proprietario/lib/appointments";
import { sendTemplateEmail } from "@/modules/proprietario/lib/email-templates/send-email";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export type SlotRow = {
  id: string; service: string; starts_at: string; duration_min: number;
  booked_by: string | null; booked_property_id: string | null; booked_subject: string | null; booked_at: string | null;
};

/** Avisa a equipe responsável. Falha no e-mail nunca desfaz o agendamento. */
export async function notifyTeam(context: { supabase: Any; claims: Any }, slot: SlotRow, action: "booked" | "canceled") {
  try {
    let propertyName: string | undefined;
    if (slot.booked_property_id) {
      const { data } = await context.supabase.from("properties").select("name").eq("id", slot.booked_property_id).maybeSingle();
      propertyName = data?.name ?? undefined;
    }
    const ownerEmail: string | undefined = context.claims?.email;
    const ownerName: string | undefined = context.claims?.user_metadata?.full_name;
    const templateData = {
      action,
      serviceLabel: SERVICES[slot.service as Service]?.label ?? slot.service,
      day: fmtDay(slot.starts_at),
      time: fmtTime(slot.starts_at),
      durationMin: slot.duration_min,
      ownerName, ownerEmail, propertyName,
      subject: slot.booked_subject ?? undefined,
    };
    for (const to of notifyRecipients(slot.service)) {
      await sendTemplateEmail("appointment-notice", to, {
        templateData,
        ...(ownerEmail ? { replyTo: ownerEmail } : {}),
        idempotencyKey: `appointment-notice-${action}-${slot.id}-${slot.booked_at ?? ""}-${to}`,
      });
    }
  } catch (e) {
    console.error("[agenda] aviso por e-mail falhou", e);
  }
}

