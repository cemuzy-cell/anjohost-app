import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/operacao/components/ui/dialog";

const schema = z
  .object({
    current: z.string().min(1, "Informe a senha atual"),
    next: z.string().min(6, "A nova senha precisa de pelo menos 6 caracteres").max(72),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "As senhas novas não são iguais", path: ["confirm"] })
  .refine((v) => v.next !== v.current, { message: "A nova senha precisa ser diferente da atual", path: ["next"] });

function friendlyError(message: string) {
  const m = message.toLowerCase();
  if (m.includes("current password") || m.includes("invalid") || m.includes("reauthentication"))
    return "Senha atual incorreta.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("leaked"))
    return "Essa senha é fraca ou já vazou na internet. Escolha outra.";
  if (m.includes("different from the old") || m.includes("same"))
    return "A nova senha precisa ser diferente da atual.";
  return "Não foi possível trocar a senha. Tente de novo.";
}

export function ChangePasswordDialog({
  open,
  onOpenChange,
  email,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}) {
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = schema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.next,
      current_password: parsed.data.current,
    });
    setSaving(false);
    if (error) {
      toast.error(friendlyError(error.message));
      return;
    }
    toast.success("Senha alterada. Use a nova senha no próximo acesso.");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Trocar minha senha</DialogTitle>
          <DialogDescription>{email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
          <PasswordField label="Senha atual" name="current" autoComplete="current-password" />
          <PasswordField label="Nova senha" name="next" autoComplete="new-password" />
          <PasswordField label="Repita a nova senha" name="confirm" autoComplete="new-password" />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? "Salvando…" : "Salvar nova senha"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PasswordField({ label, name, autoComplete }: { label: string; name: string; autoComplete: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`pw-${name}`}>{label}</Label>
      <Input
        id={`pw-${name}`}
        name={name}
        type="password"
        autoComplete={autoComplete}
        required
        maxLength={72}
        className="h-11"
      />
    </div>
  );
}
