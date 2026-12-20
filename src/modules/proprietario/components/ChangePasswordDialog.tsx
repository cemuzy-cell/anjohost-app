import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/proprietario/integrations/supabase/client";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/proprietario/components/ui/dialog";

export function ChangePasswordDialog({ triggerClassName }: { triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  function reset() { setCurrent(""); setNext(""); setConfirm(""); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 6) return void toast.error("A nova senha precisa ter pelo menos 6 caracteres");
    if (next !== confirm) return void toast.error("As senhas novas não conferem");
    if (next === current) return void toast.error("A nova senha deve ser diferente da atual");
    setLoading(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const email = u.user?.email;
      if (!email) throw new Error("Sessão expirada. Entre novamente.");
      const { error: e1 } = await supabase.auth.signInWithPassword({ email, password: current });
      if (e1) throw new Error("Senha atual incorreta");
      const { error: e2 } = await supabase.auth.updateUser({ password: next });
      if (e2) throw new Error(e2.message);
      toast.success("Senha alterada com sucesso");
      reset();
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível alterar a senha");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <button type="button" className={triggerClassName}>Trocar senha</button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Trocar senha</DialogTitle>
            <DialogDescription>Confirme sua senha atual e escolha uma nova.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2"><Label>Senha atual</Label><Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
          <div className="space-y-2"><Label>Nova senha</Label><Input type="password" autoComplete="new-password" minLength={6} value={next} onChange={(e) => setNext(e.target.value)} required /></div>
          <div className="space-y-2"><Label>Confirmar nova senha</Label><Input type="password" autoComplete="new-password" minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></div>
          <DialogFooter>
            <Button type="submit" disabled={loading}>{loading ? "Salvando..." : "Salvar nova senha"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
