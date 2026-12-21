import { locale } from "@/lib/i18n";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Trash2 } from "lucide-react";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import type { Database } from "@/modules/crm/integrations/supabase/types";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Checkbox } from "@/modules/crm/components/ui/checkbox";

export type Tarefa = Database["public"]["Tables"]["lead_tarefas"]["Row"];

export const fmtDataHora = (iso: string) =>
  new Date(iso).toLocaleString(locale(), { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export function useTarefas() {
  return useQuery({
    queryKey: ["tarefas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("lead_tarefas").select("*").order("data_hora");
      if (error) throw error;
      return data;
    },
  });
}

export function useTarefaMutations() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["tarefas"] });
  const toggle = useMutation({
    mutationFn: async ({ id, concluida }: { id: string; concluida: boolean }) => {
      const { error } = await supabase.from("lead_tarefas").update({ concluida }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("lead_tarefas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: done,
  });
  const add = useMutation({
    mutationFn: async (t: { lead_id: string; titulo: string; data_hora: string }) => {
      const { error } = await supabase.from("lead_tarefas").insert(t);
      if (error) throw error;
    },
    onSuccess: () => { done(); toast.success("Tarefa agendada"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });
  return { toggle, remove, add };
}

export function LeadTarefas({ leadId }: { leadId: string }) {
  const { data = [] } = useTarefas();
  const { toggle, remove, add } = useTarefaMutations();
  const [titulo, setTitulo] = useState("");
  const [quando, setQuando] = useState("");
  const lista = data.filter((t) => t.lead_id === leadId);
  const agora = Date.now();

  function adicionar() {
    if (!titulo.trim() || !quando) { toast.error("Informe a tarefa e a data"); return; }
    add.mutate({ lead_id: leadId, titulo: titulo.trim(), data_hora: new Date(quando).toISOString() }, {
      onSuccess: () => { setTitulo(""); setQuando(""); },
    });
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium"><CalendarClock className="h-4 w-4" /> Tarefas e agendamentos</p>
      {lista.map((t) => {
        const atrasada = !t.concluida && new Date(t.data_hora).getTime() < agora;
        return (
          <div key={t.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={t.concluida} onCheckedChange={(c) => toggle.mutate({ id: t.id, concluida: !!c })} />
            <span className={`flex-1 ${t.concluida ? "text-muted-foreground line-through" : ""}`}>{t.titulo}</span>
            <span className={`text-xs ${atrasada ? "font-medium text-destructive" : "text-muted-foreground"}`}>{fmtDataHora(t.data_hora)}</span>
            <button type="button" onClick={() => remove.mutate(t.id)} className="text-muted-foreground hover:text-destructive" aria-label="Excluir tarefa"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        );
      })}
      <div className="flex gap-2">
        <Input placeholder="Ex.: Ligar para retorno" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        <Input type="datetime-local" className="w-48" value={quando} onChange={(e) => setQuando(e.target.value)} />
        <Button type="button" variant="outline" onClick={adicionar} disabled={add.isPending}>Agendar</Button>
      </div>
    </div>
  );
}
