import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, Loader2, MessageCircle, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AvisoIa, Cabecalho, Cartao, Vazio, selectCls } from "@/modules/reservas/components/ReservasNav";
import { channelInfo, db } from "@/modules/reservas/lib/db";
import { addDays, todayKey } from "@/modules/reservas/lib/dates";
import { dataBR, imoveis, reservasEntre, whatsappLink } from "@/modules/reservas/lib/operacao";
import { DESTINO, STATUS_OCORRENCIA, TIPOS_OCORRENCIA, type Plano, type StatusOcorrencia, type TipoOcorrencia } from "@/modules/reservas/lib/ocorrencias";
import { statusIa } from "@/modules/reservas/lib/agente.functions";
import { planejarOcorrencia } from "@/modules/reservas/lib/agentes.functions";
import type { Imovel, Reserva } from "@/modules/reservas/lib/hospedagem";

export const Route = createFileRoute("/reservas/_app/ocorrencias")({
  head: () => ({ meta: [{ title: "Ocorrências · Reservas · Anjo Host" }] }),
  component: OcorrenciasPage,
});

type Ocorrencia = {
  id: string;
  booking_id: string | null;
  listing_id: string | null;
  tipo: TipoOcorrencia;
  canal: string | null;
  descricao: string;
  plano: Plano | null;
  status: StatusOcorrencia;
  notas: string | null;
  created_at: string;
};

const GRAV: Record<Plano["gravidade"], string> = {
  alta: "bg-red-100 text-red-800",
  media: "bg-amber-100 text-amber-800",
  baixa: "bg-emerald-100 text-emerald-800",
};

function OcorrenciasPage() {
  const hoje = todayKey();
  const [provedor, setProvedor] = useState<string | null | undefined>(undefined);
  const [lista, setLista] = useState<Ocorrencia[]>([]);
  const [rs, setRs] = useState<Reserva[]>([]);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [aberta, setAberta] = useState<Ocorrencia | null>(null);
  const [nova, setNova] = useState(true);
  const [tipo, setTipo] = useState<TipoOcorrencia>("dano");
  const [reservaId, setReservaId] = useState("");
  const [imovelId, setImovelId] = useState("");
  const [descricao, setDescricao] = useState("");
  const [gerando, setGerando] = useState(false);
  const [filtro, setFiltro] = useState<"abertas" | "todas">("abertas");

  async function carregar() {
    const { data, error } = await db.from("ocorrencias").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) toast.error(error.message);
    setLista((data ?? []) as Ocorrencia[]);
  }

  useEffect(() => {
    statusIa()
      .then((s) => setProvedor(s.provedor))
      .catch(() => setProvedor(null));
    void carregar();
    void Promise.all([reservasEntre(addDays(hoje, -60), addDays(hoje, 30), true), imoveis()])
      .then(([r, i]) => {
        setRs(r);
        setIms(i);
      })
      .catch(() => undefined);
  }, [hoje]);

  const nome = useMemo(() => new Map(ims.map((i) => [i.id, i.short_name || i.name])), [ims]);
  const reservasOrdenadas = useMemo(() => [...rs].sort((a, b) => b.check_in.localeCompare(a.check_in)).slice(0, 80), [rs]);
  const doAno = lista.filter((o) => o.created_at.slice(0, 4) === hoje.slice(0, 4)).length;
  const visiveis = filtro === "abertas" ? lista.filter((o) => o.status !== "resolvida") : lista;

  async function gerar() {
    if (!descricao.trim()) return void toast.error("Conte o que aconteceu.");
    setGerando(true);
    try {
      const r = await planejarOcorrencia({ data: { tipo, descricao, bookingId: reservaId || null, listingId: reservaId ? null : imovelId || null } });
      if (!r.ok) return void toast.error(r.error);
      await carregar();
      const { data } = await db.from("ocorrencias").select("*").eq("id", r.id).maybeSingle();
      if (data) {
        setAberta(data as Ocorrencia);
        setNova(false);
      }
      setDescricao("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível montar o plano");
    } finally {
      setGerando(false);
    }
  }

  async function mudarStatus(o: Ocorrencia, status: StatusOcorrencia) {
    const { error } = await db
      .from("ocorrencias")
      .update({ status, resolvida_em: status === "resolvida" ? new Date().toISOString() : null })
      .eq("id", o.id);
    if (error) return void toast.error(error.message);
    setAberta({ ...o, status });
    void carregar();
  }

  async function salvarNotas(o: Ocorrencia, notas: string) {
    if (notas === (o.notas ?? "")) return;
    const { error } = await db.from("ocorrencias").update({ notas }).eq("id", o.id);
    if (error) toast.error(error.message);
    else void carregar();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Ocorrências"
        descricao="Conte o problema e o mentor de IA devolve o passo a passo, os prazos, as provas para guardar e as mensagens prontas para o hóspede, a plataforma e o proprietário. Cada caso fica registrado aqui."
        acoes={
          <Button
            onClick={() => {
              setNova(true);
              setAberta(null);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Nova ocorrência
          </Button>
        }
      />
      <AvisoIa provedor={provedor} />

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <Cartao
          titulo="Casos"
          acao={
            <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={filtro} onChange={(e) => setFiltro(e.target.value as "abertas" | "todas")}>
              <option value="abertas">Em aberto</option>
              <option value="todas">Todos</option>
            </select>
          }
        >
          <p className="border-b border-border px-5 py-2 text-xs text-muted-foreground">{doAno} ocorrência(s) registradas em {hoje.slice(0, 4)}</p>
          {!visiveis.length ? (
            <Vazio>Nenhum caso {filtro === "abertas" ? "em aberto" : "registrado"}.</Vazio>
          ) : (
            <ul className="max-h-[560px] divide-y divide-border overflow-y-auto">
              {visiveis.map((o) => (
                <li key={o.id}>
                  <button
                    onClick={() => {
                      setAberta(o);
                      setNova(false);
                    }}
                    className={"w-full px-5 py-3 text-left text-sm " + (aberta?.id === o.id ? "bg-secondary" : "hover:bg-secondary/50")}
                  >
                    <span className="flex items-center gap-2">
                      {o.plano && <span className={"rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase " + GRAV[o.plano.gravidade]}>{o.plano.gravidade}</span>}
                      <span className="font-medium">{TIPOS_OCORRENCIA[o.tipo] ?? o.tipo}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {dataBR(o.created_at.slice(0, 10))} · {o.listing_id ? nome.get(o.listing_id) ?? "—" : "sem imóvel"} · {STATUS_OCORRENCIA[o.status]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        {nova ? (
          <Cartao titulo="O que aconteceu?">
            <div className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Tipo</Label>
                  <select className={selectCls} value={tipo} onChange={(e) => setTipo(e.target.value as TipoOcorrencia)}>
                    {Object.entries(TIPOS_OCORRENCIA).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Reserva</Label>
                  <select className={selectCls} value={reservaId} onChange={(e) => setReservaId(e.target.value)}>
                    <option value="">Sem reserva vinculada</option>
                    {reservasOrdenadas.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.guest_name} · {nome.get(r.listing_id) ?? "—"} · {dataBR(r.check_in)}–{dataBR(r.check_out)} · {channelInfo(r.channel).label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {!reservaId && (
                <div className="space-y-1.5">
                  <Label>Imóvel</Label>
                  <select className={selectCls} value={imovelId} onChange={(e) => setImovelId(e.target.value)}>
                    <option value="">Não informar</option>
                    {ims.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.short_name || i.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Descreva com detalhes</Label>
                <Textarea
                  rows={7}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex.: o hóspede saiu hoje e a TV da sala está com a tela trincada. Tenho fotos de antes da reserva. Ele diz que já estava assim."
                />
                <p className="text-xs text-muted-foreground">Não coloque CPF, cartão ou senha. Nome e datas da reserva bastam.</p>
              </div>
              <Button onClick={gerar} disabled={gerando || provedor === null}>
                {gerando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />} Montar plano de ação
              </Button>
            </div>
          </Cartao>
        ) : aberta ? (
          <Detalhe o={aberta} nome={nome} reserva={rs.find((r) => r.id === aberta.booking_id) ?? null} onStatus={mudarStatus} onNotas={salvarNotas} />
        ) : (
          <Cartao>
            <Vazio>Escolha um caso ao lado ou registre uma nova ocorrência.</Vazio>
          </Cartao>
        )}
      </div>
    </main>
  );
}

function Detalhe({
  o,
  nome,
  reserva,
  onStatus,
  onNotas,
}: {
  o: Ocorrencia;
  nome: Map<string, string>;
  reserva: Reserva | null;
  onStatus: (o: Ocorrencia, s: StatusOcorrencia) => void;
  onNotas: (o: Ocorrencia, n: string) => void;
}) {
  const [notas, setNotas] = useState(o.notas ?? "");
  useEffect(() => setNotas(o.notas ?? ""), [o.id, o.notas]);
  const p = o.plano;
  const copiar = (t: string) => {
    void navigator.clipboard.writeText(t);
    toast.success("Copiado");
  };

  return (
    <div className="space-y-4">
      <Cartao
        titulo={TIPOS_OCORRENCIA[o.tipo] ?? o.tipo}
        acao={
          <select className="h-8 rounded-md border border-input bg-background px-2 text-xs" value={o.status} onChange={(e) => onStatus(o, e.target.value as StatusOcorrencia)}>
            {Object.entries(STATUS_OCORRENCIA).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        }
      >
        <div className="space-y-3 p-5 text-sm">
          <p className="text-xs text-muted-foreground">
            {dataBR(o.created_at.slice(0, 10))} · {o.listing_id ? nome.get(o.listing_id) ?? "—" : "sem imóvel"}
            {reserva ? ` · ${reserva.guest_name} (${dataBR(reserva.check_in)}–${dataBR(reserva.check_out)})` : ""}
            {o.canal ? ` · ${channelInfo(o.canal).label}` : ""}
          </p>
          <p className="whitespace-pre-wrap rounded-xl bg-secondary/60 p-3">{o.descricao}</p>
          {p && (
            <>
              <p>
                <span className={"mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase " + GRAV[p.gravidade]}>{p.gravidade}</span>
                {p.resumo}
              </p>
              {p.alerta && (
                <p className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {p.alerta}
                </p>
              )}
            </>
          )}
        </div>
      </Cartao>

      {p && (
        <>
          <Cartao titulo="Passo a passo">
            <ol className="list-decimal space-y-2 py-4 pl-10 pr-5 text-sm">
              {p.passos.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </Cartao>
          <div className="grid gap-4 md:grid-cols-2">
            <Cartao titulo="Prazos">
              {p.prazos.length ? (
                <ul className="divide-y divide-border text-sm">
                  {p.prazos.map((x, i) => (
                    <li key={i} className="px-5 py-2.5">
                      <span className="font-medium">{x.prazo}</span>
                      <span className="block text-muted-foreground">{x.acao}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio>Sem prazos específicos.</Vazio>
              )}
            </Cartao>
            <Cartao titulo="Provas para guardar">
              {p.provas.length ? (
                <ul className="list-disc space-y-1.5 py-4 pl-10 pr-5 text-sm">
                  {p.provas.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              ) : (
                <Vazio>—</Vazio>
              )}
            </Cartao>
          </div>
          {p.mensagens.map((m, i) => {
            const wa = m.para === "hospede" ? whatsappLink(reserva?.phone, m.texto) : null;
            return (
              <Cartao
                key={i}
                titulo={`Mensagem para: ${DESTINO[m.para]}`}
                acao={
                  <div className="flex gap-2">
                    {wa && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={wa} target="_blank" rel="noreferrer">
                          <MessageCircle className="mr-1 h-3.5 w-3.5" /> WhatsApp
                        </a>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => copiar(m.texto)}>
                      <Copy className="mr-1 h-3.5 w-3.5" /> Copiar
                    </Button>
                  </div>
                }
              >
                <p className="whitespace-pre-wrap p-5 text-sm">{m.texto}</p>
              </Cartao>
            );
          })}
        </>
      )}

      <Cartao titulo="Anotações do caso">
        <div className="p-5">
          <Textarea rows={4} value={notas} onChange={(e) => setNotas(e.target.value)} onBlur={() => onNotas(o, notas)} placeholder="O que já foi feito, protocolo da plataforma, valores…" />
        </div>
      </Cartao>
    </div>
  );
}
