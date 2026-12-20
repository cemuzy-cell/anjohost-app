import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { channelInfo, normalizeWhatsAppNumber, type WhatsAppChannel } from "@/modules/atendimento/lib/channels";
import { startWhatsAppConversation } from "@/modules/atendimento/lib/inbox.functions";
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

export function NewConversationDialog({
  open,
  onOpenChange,
  channel,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  channel: WhatsAppChannel;
}) {
  const start = useServerFn(startWhatsAppConversation);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone("");
      setName("");
      setBody("");
    }
  }, [open]);

  const phoneOk = normalizeWhatsAppNumber(phone) !== null;
  const canSend = phoneOk && body.trim().length > 0 && !sending;

  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const r = await start({ data: { channel, phone, name: name.trim(), body } });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      if (r.conversationId) {
        qc.invalidateQueries({ queryKey: ["messages", r.conversationId] });
        qc.invalidateQueries({ queryKey: ["conversation", r.conversationId] });
      }
      if (!r.ok) {
        toast.error(r.error);
        if (r.conversationId) {
          onOpenChange(false);
          navigate({ to: "/atendimento/inbox/$channel/$conversationId", params: { channel, conversationId: r.conversationId } });
        }
        return;
      }
      toast.success(r.reused ? "Mensagem enviada na conversa que já existia" : "Conversa iniciada");
      onOpenChange(false);
      navigate({ to: "/atendimento/inbox/$channel/$conversationId", params: { channel, conversationId: r.conversationId } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova conversa</DialogTitle>
          <DialogDescription>
            Envia a primeira mensagem pelo {channelInfo(channel).label}. A conversa fica com você.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="nc-phone">Celular (WhatsApp)</Label>
            <Input
              id="nc-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="21 99999-9999 ou +1 555 123 4567"
              inputMode="tel"
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Números do Brasil: DDD + número. De outro país: comece com + e o código do país.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nc-name">Nome do contato (opcional)</Label>
            <Input id="nc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Souza" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nc-body">Mensagem</Label>
            <Textarea
              id="nc-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              placeholder="Olá! Aqui é da Anjo Host…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={!canSend}>
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
            Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
