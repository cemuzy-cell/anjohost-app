import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardPlus, DoorOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createOperacaoDemand, registerOperacaoCheckin, type OperacaoResult } from "@/modules/atendimento/lib/operacao.functions";
import {
  DEMAND_CATEGORIES,
  DEMAND_PRIORITIES,
  type CheckinForm,
  type DemandForm,
} from "@/modules/atendimento/lib/operacao-links";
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

function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs transition-colors",
            value === o.id
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:border-primary/50",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function done(r: OperacaoResult, close: () => void) {
  if (!r.ok) {
    toast.error(r.error);
    return;
  }
  toast.success(r.message, {
    action: { label: "Abrir", onClick: () => window.open(r.url, "_blank", "noopener,noreferrer") },
  });
  close();
}

export function DemandDialog({
  open,
  onOpenChange,
  conversationId,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conversationId: string;
  initial: DemandForm;
}) {
  const send = useServerFn(createOperacaoDemand);
  const [form, setForm] = useState(initial);
  const [requestId, setRequestId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(initial);
      setRequestId(crypto.randomUUID());
    }
  }, [open, initial]);

  const set = <K extends keyof DemandForm>(k: K, v: DemandForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (form.titulo.trim().length < 3) {
      toast.error("Escreva um título (mínimo 3 letras).");
      return;
    }
    setSaving(true);
    try {
      done(await send({ data: { conversationId, requestId, form } }), () => onOpenChange(false));
    } catch {
      toast.error("Não foi possível gerar a demanda. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardPlus className="size-5 text-primary" /> Gerar demanda
          </DialogTitle>
          <DialogDescription>A demanda é criada no Operação Dia e Noite em seu nome.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field label="Título">
            <Input
              value={form.titulo}
              onChange={(e) => set("titulo", e.target.value)}
              placeholder="Ex.: chuveiro sem água quente"
              autoFocus
            />
          </Field>
          <Field label="Categoria">
            <Chips options={DEMAND_CATEGORIES} value={form.categoria} onChange={(v) => set("categoria", v)} />
          </Field>
          <Field label="Prioridade">
            <Chips options={DEMAND_PRIORITIES} value={form.prioridade} onChange={(v) => set("prioridade", v)} />
          </Field>
          <Field label="Descrição">
            <Textarea value={form.descricao} onChange={(e) => set("descricao", e.target.value)} rows={4} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Apartamento">
              <Input value={form.imovel} onChange={(e) => set("imovel", e.target.value)} />
            </Field>
            <Field label="Código da reserva">
              <Input value={form.codigo_reserva} onChange={(e) => set("codigo_reserva", e.target.value)} />
            </Field>
            <Field label="Hóspede">
              <Input value={form.hospede_nome} onChange={(e) => set("hospede_nome", e.target.value)} />
            </Field>
            <Field label="Telefone">
              <Input value={form.hospede_telefone} onChange={(e) => set("hospede_telefone", e.target.value)} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} Gerar demanda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CheckinDialog({
  open,
  onOpenChange,
  conversationId,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conversationId: string;
  initial: CheckinForm;
}) {
  const send = useServerFn(registerOperacaoCheckin);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(initial);
  }, [open, initial]);

  const set = <K extends keyof CheckinForm>(k: K, v: CheckinForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.hospede_nome.trim() || !form.data) {
      toast.error(!form.data ? "Informe a data do check-in." : "Informe o nome do hóspede.");
      return;
    }
    setSaving(true);
    try {
      done(await send({ data: { conversationId, form } }), () => onOpenChange(false));
    } catch {
      toast.error("Não foi possível registrar o check-in. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DoorOpen className="size-5 text-primary" /> Registrar check-in
          </DialogTitle>
          <DialogDescription>
            O check-in vai para o Operação Dia e Noite. Se enviar de novo nesta conversa, ele é atualizado.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hóspede">
            <Input value={form.hospede_nome} onChange={(e) => set("hospede_nome", e.target.value)} />
          </Field>
          <Field label="Apartamento">
            <Input value={form.imovel} onChange={(e) => set("imovel", e.target.value)} />
          </Field>
          <Field label="Data do check-in">
            <Input type="date" value={form.data} onChange={(e) => set("data", e.target.value)} />
          </Field>
          <Field label="Horário de chegada">
            <Input type="time" value={form.horario} onChange={(e) => set("horario", e.target.value)} />
          </Field>
          <Field label="Data do check-out">
            <Input type="date" value={form.checkout} onChange={(e) => set("checkout", e.target.value)} />
          </Field>
          <Field label="Nº de hóspedes">
            <Input
              type="number"
              min={1}
              max={50}
              value={form.hospedes}
              onChange={(e) => set("hospedes", e.target.value)}
            />
          </Field>
          <Field label="Telefone" className="sm:col-span-2">
            <Input value={form.hospede_telefone} onChange={(e) => set("hospede_telefone", e.target.value)} />
          </Field>
          <Field label="Situação" className="sm:col-span-2">
            <Chips
              options={[
                { id: "previsto", label: "Previsto" },
                { id: "realizado", label: "Já fez check-in" },
              ]}
              value={form.status}
              onChange={(v) => set("status", v)}
            />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <Textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)} rows={3} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
