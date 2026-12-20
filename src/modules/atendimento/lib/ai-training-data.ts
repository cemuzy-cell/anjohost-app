// Browser reads/writes for AI trainings. RLS: approved staff read, admins write.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import type { Database } from "@/modules/atendimento/integrations/supabase/types";
import type { Training } from "@/modules/atendimento/lib/suggest-context";

export type TrainingRow = Database["public"]["Tables"]["ai_trainings"]["Row"];
export type TrainingInput = Pick<Training, "situation" | "guidance" | "example_reply" | "audience" | "active">;

export const trainingsQuery = queryOptions({
  queryKey: ["ai-trainings"],
  queryFn: async (): Promise<TrainingRow[]> => {
    const { data, error } = await supabase.from("ai_trainings").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },
});

const clean = (t: TrainingInput) => ({
  situation: t.situation.trim(),
  guidance: t.guidance.trim(),
  example_reply: t.example_reply?.trim() ? t.example_reply.trim() : null,
  audience: t.audience,
  active: t.active,
});

export const trainingActions = {
  async save(id: string | null, input: TrainingInput) {
    const row = clean(input);
    if (!row.situation) throw new Error("Descreva a situação.");
    if (!row.guidance && !row.example_reply) throw new Error("Diga como responder ou dê um exemplo de resposta.");
    const { error } = id
      ? await supabase.from("ai_trainings").update(row).eq("id", id)
      : await supabase.from("ai_trainings").insert(row);
    if (error) throw new Error(error.message.includes("row-level") ? "Só a Supervisão e o Master podem treinar a IA." : error.message);
  },
  async setActive(id: string, active: boolean) {
    const { error } = await supabase.from("ai_trainings").update({ active }).eq("id", id);
    if (error) throw error;
  },
  async remove(id: string) {
    const { error } = await supabase.from("ai_trainings").delete().eq("id", id);
    if (error) throw error;
  },
};
