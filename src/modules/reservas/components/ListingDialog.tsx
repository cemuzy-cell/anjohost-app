import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Listing } from "../lib/db";
import { archiveListing, saveListing } from "../lib/db";
import { channexConnect } from "../lib/channex.functions";

type Props = {
  listing: Partial<Listing> | null;
  onClose: () => void;
  onSaved: () => void;
};

export function ListingDialog({ listing, onClose, onSaved }: Props) {
  const [f, setF] = useState<Partial<Listing>>({});
  const [busy, setBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  useEffect(() => {
    setF(listing ?? {});
    setConfirmArchive(false);
  }, [listing]);
  if (!listing) return null;

  async function save() {
    if (!f.name?.trim()) { toast.error("Informe o nome do imóvel."); return; }
    if (!(Number(f.base_price) >= 0)) { toast.error("Informe o preço base."); return; }
    setBusy(true);
    try {
      await saveListing({ ...f, name: f.name.trim(), base_price: Number(f.base_price ?? 0), min_stay: Math.max(1, Number(f.min_stay ?? 1)) });
      toast.success(f.id ? "Imóvel atualizado" : "Imóvel cadastrado");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    if (!f.id) return;
    setBusy(true);
    try {
      const r = await channexConnect({ data: { listingId: f.id, appUrl: window.location.origin } });
      if (!r.ok) throw new Error(r.error);
      toast.success("Imóvel conectado à Channex e preços enviados");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível conectar.");
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    if (!f.id) return;
    if (!confirmArchive) { setConfirmArchive(true); return; }
    setBusy(true);
    try {
      await archiveListing(f.id);
      toast.success("Imóvel removido do calendário");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{f.id ? "Editar imóvel" : "Novo imóvel"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label>Nome</Label>
            <Input value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex.: Copacabana · Barata Ribeiro 301" />
          </div>
          <div className="space-y-1.5">
            <Label>Nome curto no calendário</Label>
            <Input value={f.short_name ?? ""} onChange={(e) => setF({ ...f, short_name: e.target.value })} placeholder="Ex.: Copa 301" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Preço base</Label>
              <Input type="number" min={0} value={f.base_price ?? ""} onChange={(e) => setF({ ...f, base_price: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Mín. noites</Label>
              <Input type="number" min={1} value={f.min_stay ?? 1} onChange={(e) => setF({ ...f, min_stay: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Hóspedes</Label>
              <Input type="number" min={1} value={f.max_guests ?? ""} onChange={(e) => setF({ ...f, max_guests: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div className="space-y-1.5">
              <Label>Unidades à venda</Label>
              <Input type="number" min={1} value={f.unidades ?? 1} onChange={(e) => setF({ ...f, unidades: Math.max(1, Number(e.target.value) || 1) })} />
              <p className="text-[11px] text-muted-foreground">Ex.: quarto compartilhado com 12 camas = 12</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Região (para a IA de preços)</Label>
            <Input value={f.regiao ?? ""} placeholder="Ex.: Lençóis/BA, Chapada Diamantina, centro histórico" onChange={(e) => setF({ ...f, regiao: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Comodidades e diferenciais</Label>
            <textarea className="min-h-[70px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={f.comodidades ?? ""} placeholder="Ex.: Wi-Fi, cozinha, banheiro privativo, ar-condicionado, vista, café da manhã" onChange={(e) => setF({ ...f, comodidades: e.target.value })} />
          </div>
          {f.id && (
            <div className="rounded-xl border border-border bg-secondary/50 p-3 text-sm">
              {f.channex_rate_plan_id ? (
                <p className="text-foreground">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#4F7A73]" />
                  Conectado à Channex. Preços, mínimos e datas fechadas vão para os canais automaticamente.
                </p>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-muted-foreground">Ainda não conectado aos canais (Airbnb, Booking, Decolar).</p>
                  <Button size="sm" variant="outline" onClick={connect} disabled={busy}>Conectar à Channex</Button>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {f.id ? (
            <Button variant="outline" className="text-destructive" onClick={archive} disabled={busy}>
              {confirmArchive ? "Confirmar remoção" : "Remover do calendário"}
            </Button>
          ) : <span />}
          <Button onClick={save} disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
