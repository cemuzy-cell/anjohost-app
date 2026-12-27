import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Copy, FileText, IdCard, Plus, Trash2 } from "lucide-react";
import type { Booking, HospedeReserva, Listing, Rate } from "../lib/db";
import { CHANNELS, db, linksFotosFicha, loadHospedes, notifyChannex, quote, saveBooking, saveHospedes } from "../lib/db";
import { addDays, brl } from "../lib/dates";
import { validarEstadia, type RegraEstadia } from "../lib/regras-reserva";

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
  const [acomp, setAcomp] = useState<HospedeReserva[]>([]);
  const [ficha, setFicha] = useState<HospedeReserva[]>([]);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [regras, setRegras] = useState<RegraEstadia[]>([]);
  useEffect(() => {
    setConfirmCancel(false);
    setF(draft);
    setTotalTouched(Boolean(draft?.id));
    setAcomp([]);
    setFicha([]);
    setFotos({});
    if (draft?.id) void loadHospedes(draft.id).then((h) => {
      setAcomp(h.filter((x) => !x.principal));
      const comFoto = h.filter((x) => x.doc_frente || x.selfie);
      setFicha(comFoto);
      void linksFotosFicha(comFoto.flatMap((x) => [x.doc_frente ?? "", x.doc_verso ?? "", x.selfie ?? ""])).then(setFotos).catch(() => {});
    }).catch(() => {});
  }, [draft]);
  useEffect(() => {
    void db.from("ch_regras_estadia").select("id,nome,imoveis,de,ate,dias_semana,min_noites,ativo").eq("ativo", true).then(({ data }) => setRegras((data ?? []) as RegraEstadia[]));
  }, []);

  const listing = listings.find((l) => l.id === f?.listing_id);
  const q = useMemo(
    () => (listing && f && f.check_out > f.check_in ? quote(listing, f.check_in, f.check_out, rates, f.guests) : null),
    [listing, f, rates],
  );
  const aviso = useMemo(() => {
    if (!listing || !f || f.check_out <= f.check_in) return null;
    const v = validarEstadia(
      { id: listing.id, base_price: listing.base_price, min_stay: listing.min_stay, max_guests: listing.max_guests, hospedes_incluidos: listing.hospedes_incluidos ?? null, valor_hospede_extra: listing.valor_hospede_extra ?? 0, max_noites: listing.max_noites ?? null, sem_checkin: listing.sem_checkin ?? [], sem_checkout: listing.sem_checkout ?? [] },
      f.check_in,
      f.check_out,
      f.guests ?? null,
      regras,
      rates.get(`${listing.id}|${f.check_in}`)?.min_stay ?? null,
    );
    return v.ok ? null : v.motivo;
  }, [listing, f, regras, rates]);
  if (!f) return null;
  const set = (patch: Partial<BookingDraft>) => setF({ ...f, ...patch });
  const total = totalTouched ? f.total ?? null : q?.total ?? null;

  async function save(status?: Booking["status"]) {
    if (!f) return;
    if (!f.guest_name?.trim()) { toast.error("Informe o nome do hóspede."); return; }
    if (f.check_out <= f.check_in) { toast.error("O check-out precisa ser depois do check-in."); return; }
    setBusy(true);
    try {
      const id = await saveBooking({ ...f, guest_name: f.guest_name.trim(), total, status: status ?? f.status ?? "confirmada" });
      if (id && status !== "cancelada") await saveHospedes(id, acomp);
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
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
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
              <Label>Documento (CPF ou passaporte)</Label>
              <Input value={f.documento ?? ""} onChange={(e) => set({ documento: e.target.value })} placeholder="opcional" />
            </div>
            <div className="space-y-1.5">
              <Label>Contato de emergência</Label>
              <Input value={f.contato_emergencia ?? ""} onChange={(e) => set({ contato_emergencia: e.target.value })} placeholder="nome e telefone" />
            </div>
          </div>
          {f.id && f.guia_token && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5"><IdCard className="h-4 w-4" /> Ficha dos hóspedes</Label>
                <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => { void navigator.clipboard.writeText(`${window.location.origin}/h/${f.guia_token}#ficha`); toast.success("Link da ficha copiado. Envie ao hóspede."); }}>
                  <Copy className="h-3.5 w-3.5" /> Copiar link da ficha
                </Button>
              </div>
              {f.ficha_enviada_em
                ? <p className="text-xs text-emerald-700">Enviada pelo hóspede em {new Date(f.ficha_enviada_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.</p>
                : <p className="text-xs text-amber-700">Ainda não enviada. O hóspede preenche no guia da estadia: dados, documento (frente e verso) e selfie de cada pessoa.</p>}
              {ficha.map((h) => (
                <div key={h.id ?? h.nome} className="flex items-center gap-2 rounded-md bg-muted/40 p-2">
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="truncate font-medium">{h.nome}{h.principal ? " · principal" : ""}</p>
                    <p className="text-muted-foreground">{(h.doc_tipo ?? "doc").toUpperCase()} {h.documento ?? ""}{h.nascimento ? ` · nasc. ${h.nascimento.split("-").reverse().join("/")}` : ""}</p>
                  </div>
                  {[h.doc_frente, h.doc_verso, h.selfie].map((p, k) => p && fotos[p] ? (
                    <a key={k} href={fotos[p]} target="_blank" rel="noreferrer" title={["Documento (frente)", "Documento (verso)", "Selfie"][k]}>
                      <img src={fotos[p]} alt="" className="h-12 w-12 rounded object-cover" />
                    </a>
                  ) : null)}
                </div>
              ))}
            </div>
          )}
          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <Label>Acompanhantes</Label>
              <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setAcomp([...acomp, { nome: "", documento: null, nascimento: null, telefone: null, email: null, principal: false }])}>
                <Plus className="h-3.5 w-3.5" /> Adicionar hóspede
              </Button>
            </div>
            {!acomp.length && <p className="text-xs text-muted-foreground">Nomes e documentos de quem vai junto, para o condomínio e o contrato.</p>}
            {acomp.map((h, i) => {
              const up = (p: Partial<HospedeReserva>) => setAcomp(acomp.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <Input className="h-9" value={h.nome} onChange={(e) => up({ nome: e.target.value })} placeholder="Nome" />
                  <Input className="h-9" value={h.documento ?? ""} onChange={(e) => up({ documento: e.target.value })} placeholder="Documento" />
                  <Button type="button" size="icon" variant="ghost" className="h-9 w-9" onClick={() => setAcomp(acomp.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  <Input className="h-9" value={h.telefone ?? ""} onChange={(e) => up({ telefone: e.target.value })} placeholder="Telefone (opcional)" />
                  <Input className="h-9" type="date" value={h.nascimento ?? ""} onChange={(e) => up({ nascimento: e.target.value || null })} title="Nascimento (opcional)" />
                  <span />
                </div>
              );
            })}
            {f.guests != null && acomp.length + 1 > f.guests && <p className="text-xs text-amber-700">Há mais pessoas listadas ({acomp.length + 1}) do que hóspedes na reserva ({f.guests}).</p>}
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
                {q.extra > 0 && ` (inclui ${brl(q.extra)} de hóspede extra)`}
                {totalTouched && (
                  <button type="button" className="ml-2 underline" onClick={() => { setTotalTouched(false); set({ total: null }); }}>
                    usar este valor
                  </button>
                )}
              </p>
            )}
          </div>
          {aviso && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Fora das regras do imóvel: {aviso}</p>}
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
          <div className="flex gap-2">
            {f.id && (
              <Button variant="outline" className="gap-1.5" asChild>
                <a href={`/reservas/contrato/${f.id}`} target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> Contrato</a>
              </Button>
            )}
            <Button onClick={() => save()} disabled={busy}>{busy ? "Salvando…" : "Salvar"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
