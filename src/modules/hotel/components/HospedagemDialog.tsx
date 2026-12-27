import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { brl } from "@/modules/reservas/lib/dates";
import { mudarStatus, salvarHospedagem } from "../lib/db";
import { noites, STATUS_HOSP, unidadeLivre, unidades, type Hospedagem, type Leito, type Quarto } from "../lib/hotel";
import { CANAIS } from "./base";

export type Rascunho = Partial<Hospedagem> & { entrada: string; saida: string };

const campo = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export function HospedagemDialog({ rascunho, quartos, leitos, hospedagens, onClose, onSaved }: {
  rascunho: Rascunho | null; quartos: Quarto[]; leitos: Leito[]; hospedagens: Hospedagem[]; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState<Rascunho | null>(rascunho);
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(rascunho), [rascunho]);

  const opcoes = useMemo(() => unidades(quartos, leitos), [quartos, leitos]);
  if (!f) return null;
  const set = (p: Partial<Rascunho>) => setF({ ...f, ...p });
  const chave = f.quarto_id ? `${f.quarto_id}|${f.leito_id ?? ""}` : "";
  const quarto = quartos.find((q) => q.id === f.quarto_id);
  const n = f.saida > f.entrada ? noites(f) : 0;

  function escolher(k: string) {
    const [qid = "", lid] = k.split("|");
    const q = quartos.find((x) => x.id === qid);
    set({ quarto_id: qid, leito_id: lid || null, diaria: f!.id ? f!.diaria ?? 0 : q?.diaria ?? 0, cafe_incluso: f!.id ? f!.cafe_incluso ?? true : q?.cafe_incluso ?? true, pessoas: q?.tipo === "dormitorio" ? 1 : f!.pessoas ?? Math.min(2, q?.capacidade ?? 1) });
  }

  async function salvar(status?: Hospedagem["status"]) {
    if (!f) return;
    if (!f.hospede?.trim()) return void toast.error("Informe o nome do hóspede.");
    if (!f.quarto_id) return void toast.error("Escolha o quarto ou a cama.");
    if (f.saida <= f.entrada) return void toast.error("A saída precisa ser depois da entrada.");
    if (!unidadeLivre(hospedagens, f.quarto_id, f.leito_id ?? null, f.entrada, f.saida, f.id)) return void toast.error("Essa cama ou quarto já está ocupado nessas datas.");
    setBusy(true);
    try {
      const id = await salvarHospedagem({ ...f, status: f.status ?? "reservada" });
      if (status) await mudarStatus(id, status);
      toast.success(status === "hospedado" ? "Check-in feito." : "Hospedagem salva.");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function status(s: Hospedagem["status"], msg: string) {
    if (!f?.id) return;
    setBusy(true);
    try { await mudarStatus(f.id, s); toast.success(msg); onSaved(); } catch (e) { toast.error(e instanceof Error ? e.message : "Erro"); } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-medium">{f.id ? f.hospede : "Nova hospedagem"}</DialogTitle>
          {f.id && <p className="text-xs text-muted-foreground">{STATUS_HOSP[f.status ?? "reservada"]}{f.checkin_em ? ` · check-in ${new Date(f.checkin_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}</p>}
        </DialogHeader>
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <Label>Hóspede</Label>
            <Input value={f.hospede ?? ""} onChange={(e) => set({ hospede: e.target.value })} placeholder="Nome completo" autoFocus={!f.id} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Entrada</Label><Input type="date" value={f.entrada} onChange={(e) => set({ entrada: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Saída</Label><Input type="date" value={f.saida} onChange={(e) => set({ saida: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>Quarto ou cama</Label>
            <select className={campo} value={chave} onChange={(e) => escolher(e.target.value)}>
              <option value="">Escolha…</option>
              {opcoes.map(({ quarto: q, leito: l }) => {
                const k = `${q.id}|${l?.id ?? ""}`;
                const livre = f.saida > f.entrada ? unidadeLivre(hospedagens, q.id, l?.id ?? null, f.entrada, f.saida, f.id) : true;
                return <option key={k} value={k} disabled={!livre && k !== chave}>{q.nome}{l ? ` · ${l.nome}` : ` · privativo (${q.capacidade} pessoas)`}{livre ? "" : " — ocupado"}</option>;
              })}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5"><Label>Pessoas</Label><Input type="number" min={1} max={quarto?.tipo === "dormitorio" ? 1 : quarto?.capacidade ?? 10} value={f.pessoas ?? 1} onChange={(e) => set({ pessoas: Number(e.target.value) || 1 })} /></div>
            <div className="space-y-1.5"><Label>{quarto?.tipo === "dormitorio" ? "Diária da cama" : "Diária"}</Label><Input inputMode="decimal" value={String(f.diaria ?? 0).replace(".", ",")} onChange={(e) => set({ diaria: Number(e.target.value.replace(/\./g, "").replace(",", ".")) || 0 })} /></div>
            <div className="space-y-1.5">
              <Label>Canal</Label>
              <select className={campo} value={f.canal ?? "balcao"} onChange={(e) => set({ canal: e.target.value })}>
                {Object.entries(CANAIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.cafe_incluso ?? true} onChange={(e) => set({ cafe_incluso: e.target.checked })} /> Café da manhã incluso</label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Documento</Label><Input value={f.documento ?? ""} onChange={(e) => set({ documento: e.target.value })} placeholder="CPF ou passaporte" /></div>
            <div className="space-y-1.5"><Label>Telefone</Label><Input value={f.telefone ?? ""} onChange={(e) => set({ telefone: e.target.value })} placeholder="WhatsApp" /></div>
          </div>
          <div className="space-y-1.5"><Label>Observações</Label><Textarea rows={2} value={f.observacoes ?? ""} onChange={(e) => set({ observacoes: e.target.value })} placeholder="Horário de chegada, pedidos especiais…" /></div>
          {n > 0 && <p className="rounded-md bg-secondary px-3 py-2 text-sm">{n} {n === 1 ? "noite" : "noites"} · diárias {brl((f.diaria ?? 0) * n)}</p>}
        </div>
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div className="flex gap-2">
            {f.id && f.status === "reservada" && <Button variant="ghost" className="text-destructive" disabled={busy} onClick={() => void status("cancelada", "Hospedagem cancelada.")}>Cancelar reserva</Button>}
            {f.id && f.status === "reservada" && <Button variant="ghost" disabled={busy} onClick={() => void status("no_show", "Marcado como não compareceu.")}>Não veio</Button>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void salvar()}>Salvar</Button>
            {(!f.id || f.status === "reservada") && <Button disabled={busy} onClick={() => void salvar("hospedado")}>Fazer check-in</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
