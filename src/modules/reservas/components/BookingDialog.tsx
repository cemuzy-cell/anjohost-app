import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Booking, Listing, Rate } from "../lib/db";
import { CHANNELS, notifyChannex, quote, saveBooking } from "../lib/db";
import { addDays, brl } from "../lib/dates";

export type BookingDraft = Partial<Booking> & { listing_id: string; check_in: string; check_out: string };

type Props = {
  draft: BookingDraft | null;
  listings: Listing[];
  rates: Map<string, Rate>;
  onClose: () => void;
  onSaved: () => void;
};

const field = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export function BookingDialog({ draft, listings, rates, onClose, onSaved }: Props) {
  const [f, setF] = useState<BookingDraft | null>(draft);
  const [totalTouched, setTotalTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => {
    setConfirmCancel(false);
    setF(draft);
    setTotalTouched(Boolean(draft?.id));
  }, [draft]);

  const listing = listings.find((l) => l.id === f?.listing_id);
  const q = useMemo(
    () => (listing && f && f.check_out > f.check_in ? quote(listing, f.check_in, f.check_out, rates) : null),
    [listing, f, rates],
  );
  if (!f) return null;
  const set = (patch: Partial<BookingDraft>) => setF({ ...f, ...patch });
  const total = totalTouched ? f.total ?? null : q?.total ?? null;

  async function save(status?: Booking["status"]) {
    if (!f) return;
    if (!f.guest_name?.trim()) { toast.error("Informe o nome do hóspede."); return; }
    if (f.check_out <= f.check_in) { toast.error("O check-out precisa ser depois do check-in."); return; }
    setBusy(true);
    try {
      await saveBooking({ ...f, guest_name: f.guest_name.trim(), total, status: status ?? f.status ?? "confirmada" });
      // disponibilidade mudou: avisa a Channex nas datas antigas e novas
      // reserva nova: so as datas dela; alteracao: datas antigas e novas (e o imovel antigo, se mudou)
      // so as noites afetadas: as da reserva nova e, se foi alterada, as antigas (sem os dias do meio)
      const old = f.id ? draft : null;
      const noites = new Map<string, Set<string>>();
      const marcar = (listingId: string | undefined, de: string | undefined, ate: string | undefined) => {
        if (!listingId || !de || !ate) return;
        const s = noites.get(listingId) ?? new Set<string>();
        for (let d = de; d < ate; d = addDays(d, 1)) s.add(d);
        noites.set(listingId, s);
      };
      marcar(f.listing_id, f.check_in, f.check_out);
      if (old) marcar(old.listing_id, old.check_in, old.check_out);
      const faixas: { listingId: string; from: string; to: string; fields: ["availability"] }[] = [];
      for (const [listingId, s] of noites) {
        for (const d of [...s].sort()) {
          const ult = faixas[faixas.length - 1];
          if (ult && ult.listingId === listingId && addDays(ult.to, 1) === d) ult.to = d;
          else faixas.push({ listingId, from: d, to: d, fields: ["availability"] });
        }
      }
      void notifyChannex(listings, faixas, "reserva");
      toast.success(status === "cancelada" ? "Reserva cancelada" : f.id ? "Reserva atualizada" : "Reserva criada");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{f.id ? "Reserva" : "Nova reserva"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <Label>Imóvel</Label>
            <select className={field} value={f.listing_id} onChange={(e) => set({ listing_id: e.target.value })}>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Check-in</Label>
              <Input type="date" value={f.check_in} onChange={(e) => {
                const ci = e.target.value;
                set({ check_in: ci, check_out: f.check_out <= ci ? addDays(ci, 1) : f.check_out });
              }} />
            </div>
            <div className="space-y-1.5">
              <Label>Check-out</Label>
              <Input type="date" value={f.check_out} min={addDays(f.check_in, 1)} onChange={(e) => set({ check_out: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Hóspede</Label>
            <Input value={f.guest_name ?? ""} onChange={(e) => set({ guest_name: e.target.value })} placeholder="Nome completo" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Hóspedes</Label>
              <Input type="number" min={1} value={f.guests ?? ""} onChange={(e) => set({ guests: e.target.value ? Number(e.target.value) : null })} />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label>Telefone</Label>
              <Input value={f.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} placeholder="+55 21 9…" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input type="email" value={f.email ?? ""} onChange={(e) => set({ email: e.target.value })} placeholder="opcional" />
            </div>
            <div className="space-y-1.5">
              <Label>Hora de entrada</Label>
              <Input type="time" value={f.hora_entrada ?? ""} onChange={(e) => set({ hora_entrada: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Hora de saída</Label>
              <Input type="time" value={f.hora_saida ?? ""} onChange={(e) => set({ hora_saida: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Canal</Label>
              <select className={field} value={f.channel ?? "direto"} onChange={(e) => set({ channel: e.target.value })}>
                {Object.entries(CHANNELS).map(([k, c]) => (
                  <option key={k} value={k}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <select className={field} value={f.status ?? "confirmada"} onChange={(e) => set({ status: e.target.value as Booking["status"] })}>
                <option value="confirmada">Confirmada</option>
                <option value="pendente">Pendente</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Valor total</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
              <Input className="pl-9" type="number" min={0} value={total ?? ""} onChange={(e) => {
                setTotalTouched(true);
                set({ total: e.target.value === "" ? null : Number(e.target.value) });
              }} />
            </div>
            {q && (
              <p className="text-xs text-muted-foreground">
                {q.nights} noite(s) pelo calendário: {brl(q.total)}
                {totalTouched && (
                  <button type="button" className="ml-2 underline" onClick={() => { setTotalTouched(false); set({ total: null }); }}>
                    usar este valor
                  </button>
                )}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Observações</Label>
            <Textarea rows={2} value={f.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          {f.id ? (
            <Button variant="outline" className="text-destructive" disabled={busy} onClick={() => {
              if (confirmCancel) void save("cancelada");
              else setConfirmCancel(true);
            }}>
              {confirmCancel ? "Confirmar cancelamento" : "Cancelar reserva"}
            </Button>
          ) : <span />}
          <Button onClick={() => save()} disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
