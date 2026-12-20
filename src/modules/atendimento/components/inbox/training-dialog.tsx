import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trainingActions, trainingsQuery, type TrainingInput } from "@/modules/atendimento/lib/ai-training-data";
import { TRAINING_AUDIENCES } from "@/modules/atendimento/lib/suggest-context";
import { Button } from "@/modules/atendimento/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/atendimento/components/ui/dialog";
import { Label } from "@/modules/atendimento/components/ui/label";
import { Switch } from "@/modules/atendimento/components/ui/switch";
import { Textarea } from "@/modules/atendimento/components/ui/textarea";
import { cn } from "@/modules/atendimento/lib/utils";

export const EMPTY_TRAINING: TrainingInput = {
  situation: "",
  guidance: "",
  example_reply: "",
  audience: "todos",
  active: true,
};

export function TrainingDialog({
  open,
  onOpenChange,
  id,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  id: string | null;
  initial: TrainingInput;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<TrainingInput>(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(initial);
  }, [open, initial]);

  const set = <K extends keyof TrainingInput>(k: K, v: TrainingInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await trainingActions.save(id, form);
      await qc.invalidateQueries({ queryKey: trainingsQuery.queryKey });
      toast.success(id ? "Treinamento atualizado" : "A IA aprendeu esta situação");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="size-5 text-primary" />
            {id ? "Editar treinamento" : "Ensinar a IA"}
          </DialogTitle>
          <DialogDescription>
            Diga em que situação e como a IA deve responder. Vale para as próximas sugestões de toda a equipe.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="t-situation">Situação</Label>
            <Textarea
              id="t-situation"
              value={form.situation}
              onChange={(e) => set("situation", e.target.value)}
              rows={2}
              placeholder="Ex.: hóspede pede early check-in ou para deixar as malas antes do horário"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-guidance">Como a IA deve responder</Label>
            <Textarea
              id="t-guidance"
              value={form.guidance}
              onChange={(e) => set("guidance", e.target.value)}
              rows={3}
              placeholder="Ex.: dizer que depende da limpeza, que confirmamos no dia até 11h, e oferecer guardar as malas na portaria"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-example">
              Exemplo de resposta <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea
              id="t-example"
              value={form.example_reply ?? ""}
              onChange={(e) => set("example_reply", e.target.value)}
              rows={4}
              placeholder="Escreva a resposta ideal, do jeito que a Anjo Host fala"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Vale para</Label>
            <div className="flex flex-wrap gap-1.5">
              {TRAINING_AUDIENCES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => set("audience", a.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-colors",
                    form.audience === a.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:border-primary/50",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.active} onCheckedChange={(v) => set("active", v)} />
            Ativo (a IA usa nas sugestões)
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
