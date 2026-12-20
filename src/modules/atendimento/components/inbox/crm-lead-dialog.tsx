import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createCrmLead } from "@/modules/atendimento/lib/crm.functions";
import { CRM_LEAD_TIPOS, crmLeadProblem, type CrmLeadForm } from "@/modules/atendimento/lib/crm-links";
import { Button } from "@/modules/atendimento/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/atendimento/components/ui/dialog";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Label } from "@/modules/atendimento/components/ui/label";
import { Textarea } from "@/modules/atendimento/components/ui/textarea";
import { cn } from "@/modules/atendimento/lib/utils";

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function CrmLeadDialog({
  open,
  onOpenChange,
  conversationId,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conversationId: string;
  initial: CrmLeadForm;
}) {
  const send = useServerFn(createCrmLead);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(initial);
  }, [open, initial]);

  const set = <K extends keyof CrmLeadForm>(k: K, v: CrmLeadForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const problem = crmLeadProblem(form);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const r = await send({ data: { conversationId, form } });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.message, {
        action: { label: "Abrir CRM", onClick: () => window.open(r.url, "_blank", "noopener,noreferrer") },
      });
      onOpenChange(false);
    } catch {
      toast.error("Não foi possível criar o lead. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-primary" /> Criar lead no CRM
          </DialogTitle>
          <DialogDescription>
            O contato entra no Anjo Host CRM como lead novo, com origem WhatsApp e seu nome como atendente.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Tipo">
            <div className="flex flex-wrap gap-1.5">
              {CRM_LEAD_TIPOS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => set("tipo", t.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-colors",
                    form.tipo === t.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:border-primary/50",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Proprietário">
              <Input value={form.proprietario} onChange={(e) => set("proprietario", e.target.value)} autoFocus />
            </Field>
            <Field label="Celular">
              <Input value={form.celular} onChange={(e) => set("celular", e.target.value)} />
            </Field>
            <Field label="E-mail (opcional)">
              <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
            </Field>
            <Field label="Bairro (opcional)">
              <Input value={form.bairro} onChange={(e) => set("bairro", e.target.value)} placeholder="Ex.: Copacabana" />
            </Field>
          </div>
          <Field label="Endereço completo (opcional)">
            <Input value={form.endereco_completo} onChange={(e) => set("endereco_completo", e.target.value)} />
          </Field>
          <Field label="Observações">
            <Textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} rows={4} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} Criar lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
