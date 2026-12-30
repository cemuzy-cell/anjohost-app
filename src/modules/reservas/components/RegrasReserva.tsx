import { useCallback, useEffect, useState } from "react";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { toast } from "sonner";
import { Loader2, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { brl } from "@/modules/reservas/lib/dates";
import { DIAS_SEMANA, type RegraEstadia } from "@/modules/reservas/lib/regras-reserva";
import { channexSyncRegras } from "@/modules/reservas/lib/channex.functions";

type ImRegra = {
  id: string;
  name: string;
  short_name: string | null;
  active: boolean;
  base_price: number;
  min_stay: number;
  max_guests: number | null;
  hospedes_incluidos: number | null;
  valor_hospede_extra: number;
  max_noites: number | null;
  sem_checkin: number[];
  sem_checkout: number[];
  channex_rate_plan_id: string | null;
};

const COLS = "id,name,short_name,active,base_price,min_stay,max_guests,hospedes_incluidos,valor_hospede_extra,max_noites,sem_checkin,sem_checkout,channex_rate_plan_id";

/** Aba "Regras de reserva": hóspede extra, mínimo/máximo de noites, dias sem entrada/saída e estadia mínima por período. */
export function RegrasReserva() {
  const [ims, setIms] = useState<ImRegra[] | null>(null);
  const [regras, setRegras] = useState<RegraEstadia[]>([]);
  const [regra, setRegra] = useState<(Omit<RegraEstadia, "id"> & { id?: string }) | null>(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    const [i, r] = await Promise.all([
      db.from("ch_listings").select(COLS).eq("active", true).order("sort_order").order("name"),
      db.from("ch_regras_estadia").select("*").order("created_at"),
    ]);
    if (i.error || r.error) return void toast.error((i.error ?? r.error)?.message ?? "Erro ao carregar");
    setIms(((i.data ?? []) as ImRegra[]).map((x) => ({ ...x, valor_hospede_extra: Number(x.valor_hospede_extra), sem_checkin: x.sem_checkin ?? [], sem_checkout: x.sem_checkout ?? [] })));
    setRegras((r.data ?? []) as RegraEstadia[]);
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function campo(id: string, campos: Partial<ImRegra>) {
    const { error } = await db.from("ch_listings").update(campos).eq("id", id);
    if (error) { toast.error(error.message); throw new Error(error.message); }
    setIms((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ...campos } : x)));
    toast.success("Salvo. Envie para a Channex para valer nos canais.");
  }
  async function salvarRegra() {
    if (!regra) return;
    if (!regra.nome.trim()) return void toast.error("Informe o nome");
    if (!(regra.min_noites >= 1)) return void toast.error("Mínimo de noites inválido");
    const { id, ...dados } = regra;
    const { error } = await (id ? db.from("ch_regras_estadia").update(dados).eq("id", id) : db.from("ch_regras_estadia").insert(dados));
    if (error) return void toast.error(error.message);
    setRegra(null);
    toast.success("Regra salva. Envie para a Channex para valer nos canais.");
    void carregar();
  }
  async function apagarRegra(id: string) {
    const { error } = await db.from("ch_regras_estadia").delete().eq("id", id);
    if (error) toast.error(error.message);
    else void carregar();
  }
  async function enviar() {
    if (!ims) return;
    const ids = ims.filter((i) => i.channex_rate_plan_id).map((i) => i.id);
    if (!ids.length) return void toast.error("Nenhum imóvel conectado à Channex ainda.");
    setEnviando(true);
    try {
      const r = await channexSyncRegras({ data: { listingIds: ids } });
      if (!r.ok) return void toast.error(r.error);
      const n = r.result.feitos.length;
      if (r.result.erros.length) toast.error(`${n} imóvel(is) enviados; ${r.result.erros.length} com erro: ${r.result.erros[0]}`);
      else toast.success(`Regras enviadas para ${n} imóvel(is). Confira na Channex se cada canal está ligado à tarifa dele.`);
    } finally {
      setEnviando(false);
    }
  }

  if (!ims) return <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const nome = (id: string) => ims.find((i) => i.id === id)?.short_name || ims.find((i) => i.id === id)?.name || "?";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D3A85B]/40 bg-[#D3A85B]/10 px-4 py-3 text-sm">
        <p>Depois de alterar, envie para a Channex: ela atualiza a tarifa com hóspede extra, cria a tarifa de cada canal com a margem e reenvia mínimo de noites e dias sem entrada/saída.</p>
        <Button size="sm" className="gap-1.5" disabled={enviando} onClick={() => void enviar()}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar para a Channex
        </Button>
      </div>

      <Cartao titulo="Hóspedes, noites e dias de entrada e saída">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-2">Imóvel</th>
                <th className="px-3 py-2">Capacidade</th>
                <th className="px-3 py-2">Incluídos na diária</th>
                <th className="px-3 py-2">R$ por hóspede extra/noite</th>
                <th className="px-3 py-2">Mín. noites</th>
                <th className="px-3 py-2">Máx. noites</th>
                <th className="px-3 py-2">Sem check-in</th>
                <th className="px-3 py-2">Sem check-out</th>
              </tr>
            </thead>
            <tbody>
              {ims.map((i) => (
                <tr key={i.id} className="border-b border-border/60 last:border-0 align-top">
                  <td className="px-4 py-2 font-medium">{i.short_name || i.name}{!i.channex_rate_plan_id && <span className="block text-[11px] font-normal text-muted-foreground">sem Channex</span>}</td>
                  <td className="px-3 py-2"><Num valor={i.max_guests} onSalvar={(v) => campo(i.id, { max_guests: v })} /></td>
                  <td className="px-3 py-2"><Num valor={i.hospedes_incluidos} placeholder={String(i.max_guests ?? "todos")} onSalvar={(v) => campo(i.id, { hospedes_incluidos: v })} /></td>
                  <td className="px-3 py-2">
                    <Num valor={i.valor_hospede_extra || null} decimal onSalvar={(v) => campo(i.id, { valor_hospede_extra: v ?? 0 })} />
                    {i.valor_hospede_extra > 0 && i.max_guests && <span className="mt-1 block text-[11px] text-muted-foreground">com {i.max_guests}: {brl(Number(i.base_price) + Math.max(0, i.max_guests - (i.hospedes_incluidos ?? i.max_guests)) * i.valor_hospede_extra)}</span>}
                  </td>
                  <td className="px-3 py-2"><Num valor={i.min_stay} onSalvar={(v) => campo(i.id, { min_stay: Math.max(1, v ?? 1) })} /></td>
                  <td className="px-3 py-2"><Num valor={i.max_noites} placeholder="sem limite" onSalvar={(v) => campo(i.id, { max_noites: v })} /></td>
                  <td className="px-3 py-2"><DiasSalvar valor={i.sem_checkin} onSalvar={(v) => campo(i.id, { sem_checkin: v })} /></td>
                  <td className="px-3 py-2"><DiasSalvar valor={i.sem_checkout} onSalvar={(v) => campo(i.id, { sem_checkout: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-xs text-muted-foreground">Hóspedes incluídos vazio = a diária vale para a capacidade toda. Os dias marcados bloqueiam a entrada ou a saída nesse dia da semana em todos os canais.</p>
      </Cartao>

      <Cartao
        titulo="Mínimo de noites por período e dia da semana"
        acao={<Button size="sm" className="gap-1.5" onClick={() => setRegra({ nome: "", imoveis: [], de: null, ate: null, dias_semana: [], min_noites: 3, ativo: true })}><Plus className="h-4 w-4" /> Nova regra</Button>}
      >
        {!regras.length ? (
          <Vazio>Nenhuma regra. Exemplos: Réveillon mínimo 5 noites; chegada na sexta mínimo 2 noites; Carnaval mínimo 4 noites.</Vazio>
        ) : (
          <ul className="divide-y divide-border">
            {regras.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <SwitchSalvar valor={r.ativo} onSalvar={async (v) => { const { error } = await db.from("ch_regras_estadia").update({ ativo: v }).eq("id", r.id); if (error) throw new Error(error.message); void carregar(); }} />
                <div className="flex-1">
                  <p className="font-medium">{r.nome} · mínimo {r.min_noites} noites</p>
                  <p className="text-xs text-muted-foreground">
                    {r.de || r.ate ? `${r.de ?? "…"} a ${r.ate ?? "…"}` : "o ano todo"} · {r.dias_semana.length ? `chegada ${r.dias_semana.map((d) => DIAS_SEMANA[d]).join(", ")}` : "qualquer dia"} · {r.imoveis.length ? r.imoveis.map(nome).join(", ") : "todos os imóveis"}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setRegra({ ...r })}>Editar</Button>
                <Button size="icon" variant="ghost" onClick={() => void apagarRegra(r.id)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
        <p className="px-5 py-3 text-xs text-muted-foreground">Vale a maior regra para a data de chegada. Um mínimo ajustado à mão no calendário ou pelo agente de preços tem prioridade.</p>
      </Cartao>

      <Dialog open={!!regra} onOpenChange={(o) => !o && setRegra(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{regra?.id ? "Editar regra" : "Nova regra de mínimo de noites"}</DialogTitle></DialogHeader>
          {regra && (
            <div className="space-y-3">
              <div className="grid grid-cols-[1fr_110px] gap-3">
                <Campo label="Nome"><Input value={regra.nome} onChange={(e) => setRegra({ ...regra, nome: e.target.value })} placeholder="ex.: Réveillon" /></Campo>
                <Campo label="Mín. noites"><Input type="number" min={1} value={regra.min_noites} onChange={(e) => setRegra({ ...regra, min_noites: Number(e.target.value) })} /></Campo>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="De (opcional)"><Input type="date" value={regra.de ?? ""} onChange={(e) => setRegra({ ...regra, de: e.target.value || null })} /></Campo>
                <Campo label="Até (opcional)"><Input type="date" value={regra.ate ?? ""} onChange={(e) => setRegra({ ...regra, ate: e.target.value || null })} /></Campo>
              </div>
              <Campo label="Dias de chegada (nenhum = todos)"><Dias valor={regra.dias_semana} onChange={(v) => setRegra({ ...regra, dias_semana: v })} /></Campo>
              <Campo label="Imóveis (nenhum marcado = todos)">
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                  {ims.map((i) => {
                    const on = regra.imoveis.includes(i.id);
                    return (
                      <button key={i.id} type="button" onClick={() => setRegra({ ...regra, imoveis: on ? regra.imoveis.filter((x) => x !== i.id) : [...regra.imoveis, i.id] })} className={"rounded-full border px-3 py-1 text-xs " + (on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                        {i.short_name || i.name}
                      </button>
                    );
                  })}
                </div>
              </Campo>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setRegra(null)}>Cancelar</Button><Button onClick={() => void salvarRegra()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Num({ valor, onSalvar, placeholder, decimal }: { valor: number | null; onSalvar: (v: number | null) => unknown; placeholder?: string; decimal?: boolean }) {
  return (
    <div className="w-40">
      <CampoSalvar
        type="number"
        min={0}
        step={decimal ? "0.01" : "1"}
        className="h-8 w-24"
        placeholder={placeholder}
        avisar={false}
        valor={valor == null ? "" : String(valor)}
        validar={(t) => (t.trim() === "" || Number.isFinite(Number(t.replace(",", "."))) ? null : "Valor inválido")}
        onSalvar={(t) => { const n = t.trim() === "" ? null : Number(t.replace(",", ".")); return onSalvar(n == null ? null : decimal ? n : Math.round(n)); }}
      />
    </div>
  );
}

function Dias({ valor, onChange }: { valor: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {DIAS_SEMANA.map((d, i) => {
        const on = valor.includes(i);
        return (
          <button key={d} type="button" onClick={() => onChange(on ? valor.filter((x) => x !== i) : [...valor, i].sort())} className={"h-7 w-9 rounded-md border text-[11px] " + (on ? "border-destructive bg-destructive/10 text-destructive" : "border-border text-muted-foreground")}>
            {d}
          </button>
        );
      })}
    </div>
  );
}

function DiasSalvar({ valor, onSalvar }: { valor: number[]; onSalvar: (v: number[]) => unknown }) {
  const d = useSalvarDepois(valor, onSalvar, undefined, false);
  return (
    <div className="space-y-1.5">
      <Dias valor={d.rascunho} onChange={d.setRascunho} />
      {d.botoes}
    </div>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
