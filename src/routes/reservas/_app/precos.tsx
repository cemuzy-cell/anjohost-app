import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AvisoIa, Cabecalho, Cartao, Vazio, selectCls } from "@/modules/reservas/components/ReservasNav";
import { aplicarPrecoBase, aplicarSugestoes, loadAcrescimos, loadListings, loadWindow, removeAcrescimo, saveAcrescimo, type AcrescimoRow, type Listing, type Rate } from "@/modules/reservas/lib/db";
import { addDays, brl, todayKey, WEEKDAYS_SHORT, weekday } from "@/modules/reservas/lib/dates";
import { dataBR } from "@/modules/reservas/lib/operacao";
import { aplicarAcrescimos, aplicarIa, mudou, sugerir, type AnalisePrecoBase, type Sugestao } from "@/modules/reservas/lib/precificacao";
import { statusIa } from "@/modules/reservas/lib/agente.functions";
import { analisarPrecos, sugerirPrecoBase } from "@/modules/reservas/lib/agentes.functions";

export const Route = createFileRoute("/reservas/_app/precos")({
  head: () => ({ meta: [{ title: "Preços IA · Reservas · Anjo Host" }] }),
  component: PrecosPage,
});

const chave = (s: { listing_id: string; date: string }) => `${s.listing_id}|${s.date}`;

function PrecosPage() {
  const hoje = todayKey();
  const [provedor, setProvedor] = useState<string | null | undefined>(undefined);
  const [listings, setListings] = useState<Listing[]>([]);
  const [imovel, setImovel] = useState<string>("todos");
  const [dias, setDias] = useState(60);
  const [rates, setRates] = useState<Rate[]>([]);
  const [sugs, setSugs] = useState<Sugestao[]>([]);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [resumoIa, setResumoIa] = useState<string>("");
  const [carregando, setCarregando] = useState(true);
  const [analisando, setAnalisando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [soMudancas, setSoMudancas] = useState(true);
  const [base, setBase] = useState<AnalisePrecoBase | null>(null);
  const [calcBase, setCalcBase] = useState(false);
  const [aplicandoBase, setAplicandoBase] = useState(false);
  const [acrescimos, setAcrescimos] = useState<AcrescimoRow[]>([]);
  const [novo, setNovo] = useState({ nome: "", de: "", ate: "", pct: "" });
  const ativos = acrescimos.filter((a) => a.ativo && a.ate >= hoje);

  useEffect(() => {
    statusIa()
      .then((s) => setProvedor(s.provedor))
      .catch(() => setProvedor(null));
  }, []);

  async function carregar() {
    setCarregando(true);
    setResumoIa("");
    try {
      const ls = listings.length ? listings : await loadListings();
      if (!listings.length) setListings(ls);
      const { rates: rt, bookings } = await loadWindow(addDays(hoje, -30), dias + 60);
      setRates(rt);
      const alvo = imovel === "todos" ? ls : ls.filter((l) => l.id === imovel);
      const acr = await loadAcrescimos().catch(() => [] as AcrescimoRow[]);
      setAcrescimos(acr);
      const s0 = sugerir({
        hoje,
        de: hoje,
        dias,
        imoveis: alvo.map((l) => ({ id: l.id, name: l.short_name || l.name, base_price: Number(l.base_price), min_stay: l.min_stay })),
        tarifas: rt,
        reservas: bookings,
        carteira: ls.length,
      });
      const s = aplicarAcrescimos(s0, acr.filter((a) => a.ativo));
      setSugs(s);
      setMarcadas(new Set(s.filter(mudou).map(chave)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imovel, dias]);

  const nome = useMemo(() => new Map(listings.map((l) => [l.id, l.short_name || l.name])), [listings]);
  const visiveis = useMemo(() => (soMudancas ? sugs.filter(mudou) : sugs), [sugs, soMudancas]);
  const selecionadas = sugs.filter((s) => marcadas.has(chave(s)));
  const ganho = selecionadas.reduce((t, s) => t + (s.sugerido - s.atual), 0);

  async function pedirIa() {
    setAnalisando(true);
    try {
      const alvo = imovel === "todos" ? listings : listings.filter((l) => l.id === imovel);
      const r = await analisarPrecos({
        data: { imoveis: alvo.map((l) => ({ id: l.id, name: l.short_name || l.name, base_price: Number(l.base_price), min_stay: l.min_stay })), sugestoes: sugs },
      });
      if (!r.ok) return void toast.error(r.error);
      setResumoIa(r.resumo || "A IA revisou e manteve as sugestões.");
      const novas = aplicarAcrescimos(aplicarIa(sugs, r.ajustes), ativos);
      setSugs(novas);
      setMarcadas((m) => new Set([...m, ...r.ajustes.map(chave)]));
      toast.success(r.ajustes.length ? `A IA ajustou ${r.ajustes.length} noite(s)` : "A IA manteve as sugestões");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "A IA não respondeu");
    } finally {
      setAnalisando(false);
    }
  }

  async function pedirPrecoBase() {
    setCalcBase(true);
    try {
      const alvo = imovel === "todos" ? listings : listings.filter((l) => l.id === imovel);
      const r = await sugerirPrecoBase({ data: { ids: alvo.map((l) => l.id) } });
      if (!r.ok) return void toast.error(r.error);
      setBase(r);
      toast.success(`Preço base sugerido para ${r.precos.length} imóvel(is)`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "A IA não respondeu");
    } finally {
      setCalcBase(false);
    }
  }

  async function aplicarBase() {
    if (!base) return;
    setAplicandoBase(true);
    try {
      const n = await aplicarPrecoBase(base.precos, listings);
      toast.success(`Preço base, mínimo e máximo gravados em ${n} imóvel(is) e enviados aos canais`);
      const ls = await loadListings();
      setListings(ls);
      setBase(null);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível aplicar");
    } finally {
      setAplicandoBase(false);
    }
  }

  async function criarAcrescimo() {
    const pct = Number(novo.pct.replace(",", "."));
    if (!novo.nome.trim() || !novo.de || !novo.ate || !(pct > 0)) return void toast.error("Preencha nome, datas e o percentual.");
    if (novo.ate < novo.de) return void toast.error("A data final precisa ser depois da inicial.");
    try {
      await saveAcrescimo({ nome: novo.nome.trim(), de: novo.de, ate: novo.ate, pct });
      setNovo({ nome: "", de: "", ate: "", pct: "" });
      toast.success("Acréscimo salvo. As sugestões já consideram o novo percentual.");
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    }
  }

  async function tirarAcrescimo(id: string) {
    try {
      await removeAcrescimo(id);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover");
    }
  }

  async function aplicar() {
    if (!selecionadas.length) return void toast.error("Marque as noites que quer aplicar.");
    setAplicando(true);
    try {
      const current = new Map(rates.map((r) => [chave(r), r]));
      const n = await aplicarSugestoes(
        selecionadas.map((s) => ({ listing_id: s.listing_id, date: s.date, price: s.sugerido, min_stay: s.estadiaSugerida })),
        current,
        listings,
      );
      toast.success(`${n} noite(s) atualizadas no calendário e enviadas aos canais conectados`);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível aplicar");
    } finally {
      setAplicando(false);
    }
  }

  function alternar(k: string) {
    setMarcadas((m) => {
      const n = new Set(m);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Preços IA"
        descricao="O agente olha as noites livres e sugere preço e estadia mínima: fim de semana, feriados, Réveillon, Carnaval, ocupação da carteira, última hora e buracos entre reservas. Você revisa e aplica; o calendário e os canais conectados são atualizados."
        acoes={
          <>
            <Button variant="outline" onClick={pedirPrecoBase} disabled={calcBase || !listings.length || provedor === null}>
              {calcBase ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />} Preço base pela IA
            </Button>
            <Button variant="outline" onClick={pedirIa} disabled={analisando || !sugs.length || provedor === null}>
              {analisando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />} Revisar com IA
            </Button>
            <Button onClick={aplicar} disabled={aplicando || !selecionadas.length}>
              {aplicando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Aplicar {selecionadas.length || ""}
            </Button>
          </>
        }
      />
      <AvisoIa provedor={provedor} />

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_160px_auto]">
        <select className={selectCls} value={imovel} onChange={(e) => setImovel(e.target.value)}>
          <option value="todos">Todos os imóveis</option>
          {listings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.short_name || l.name}
            </option>
          ))}
        </select>
        <select className={selectCls} value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={30}>Próximos 30 dias</option>
          <option value={60}>Próximos 60 dias</option>
          <option value={90}>Próximos 90 dias</option>
          <option value={180}>Próximos 180 dias</option>
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soMudancas} onChange={(e) => setSoMudancas(e.target.checked)} /> Só o que muda
        </label>
      </div>

      <Cartao titulo="Acréscimos por período (% em cima do sugerido)">
        <div className="space-y-3 px-4 py-3 text-sm">
          {ativos.length ? (
            <ul className="divide-y divide-border">
              {ativos.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium">{a.nome}</span> · {dataBR(a.de)} a {dataBR(a.ate)} · <span className="font-medium text-emerald-700">+{a.pct}%</span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void tirarAcrescimo(a.id)}>Remover</Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nenhum acréscimo. Use para datas especiais: o preço automático e as sugestões somam o percentual em cima do preço sugerido.</p>
          )}
          <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_90px_auto]">
            <input className={selectCls} placeholder="Nome (ex.: Carnaval)" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
            <input className={selectCls} type="date" value={novo.de} onChange={(e) => setNovo({ ...novo, de: e.target.value })} />
            <input className={selectCls} type="date" value={novo.ate} onChange={(e) => setNovo({ ...novo, ate: e.target.value })} />
            <input className={selectCls} placeholder="%" inputMode="decimal" value={novo.pct} onChange={(e) => setNovo({ ...novo, pct: e.target.value })} />
            <Button variant="outline" onClick={() => void criarAcrescimo()}>Adicionar</Button>
          </div>
          <p className="text-xs text-muted-foreground">As datas são as noites (a última noite é a véspera do check-out).</p>
        </div>
      </Cartao>

      {base && (
        <Cartao
          titulo="Preço base sugerido pela IA"
          acao={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setBase(null)}>Descartar</Button>
              <Button size="sm" onClick={aplicarBase} disabled={aplicandoBase}>
                {aplicandoBase ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />} Aplicar preço base
              </Button>
            </div>
          }
        >
          <div className="space-y-2 px-4 pt-3 text-sm text-muted-foreground">
            <p>{base.resumo}</p>
            {base.temporadas && <p><span className="font-medium text-foreground">Temporadas:</span> {base.temporadas}</p>}
          </div>
          <div className="overflow-x-auto">
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2">Imóvel</th>
                  <th className="px-2 py-2 text-right">Atual</th>
                  <th className="px-2 py-2 text-right">Base</th>
                  <th className="px-2 py-2 text-right">Baixa</th>
                  <th className="px-2 py-2 text-right">Alta</th>
                  <th className="px-2 py-2 text-right">Mín. / máx.</th>
                  <th className="px-2 py-2 text-right">Sex-sáb</th>
                  <th className="px-2 py-2">Por quê</th>
                </tr>
              </thead>
              <tbody>
                {base.precos.map((p) => {
                  const l = listings.find((x) => x.id === p.listing_id);
                  return (
                    <tr key={p.listing_id} className="border-b border-border/60 last:border-0 align-top">
                      <td className="px-4 py-2 font-medium">{l ? l.short_name || l.name : "—"}</td>
                      <td className="px-2 py-2 text-right text-muted-foreground">{l ? brl(Number(l.base_price)) : "—"}</td>
                      <td className="px-2 py-2 text-right font-medium">{brl(p.preco_base)}</td>
                      <td className="px-2 py-2 text-right">{brl(p.baixa)}</td>
                      <td className="px-2 py-2 text-right">{brl(p.alta)}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-right">{brl(p.minimo)} / {brl(p.maximo)}</td>
                      <td className="px-2 py-2 text-right">+{p.fim_de_semana_pct}%</td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{p.justificativa}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {base.fontes.length > 0 && (
            <p className="px-4 py-3 text-xs text-muted-foreground">
              Fontes: {base.fontes.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="underline">{i ? ", " : ""}{new URL(u).hostname}</a>)}
            </p>
          )}
        </Cartao>
      )}

      {resumoIa && (
        <div className="mb-4 rounded-2xl border border-border bg-secondary/50 p-4 text-sm">
          <p className="font-medium">Análise da IA</p>
          <p className="mt-1 text-muted-foreground">{resumoIa}</p>
        </div>
      )}

      <Cartao
        titulo={`${visiveis.length} noite(s) livres`}
        acao={
          selecionadas.length ? (
            <span className="text-sm text-muted-foreground">
              Selecionadas: {selecionadas.length} · diferença {ganho >= 0 ? "+" : ""}
              {brl(ganho)} se todas forem reservadas
            </span>
          ) : null
        }
      >
        {carregando ? (
          <Vazio>Calculando…</Vazio>
        ) : !visiveis.length ? (
          <Vazio>{sugs.length ? "Os preços atuais já batem com as regras." : "Nenhuma noite livre no período, ou os imóveis estão sem preço base."}</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2">
                    <input
                      type="checkbox"
                      checked={visiveis.every((s) => marcadas.has(chave(s)))}
                      onChange={(e) => setMarcadas(e.target.checked ? new Set([...marcadas, ...visiveis.map(chave)]) : new Set())}
                    />
                  </th>
                  <th className="px-2 py-2">Noite</th>
                  {imovel === "todos" && <th className="px-2 py-2">Imóvel</th>}
                  <th className="px-2 py-2 text-right">Atual</th>
                  <th className="px-2 py-2 text-right">Sugerido</th>
                  <th className="px-2 py-2 text-right">Var.</th>
                  <th className="px-2 py-2 text-center">Mín. noites</th>
                  <th className="px-2 py-2">Por quê</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((s) => {
                  const k = chave(s);
                  return (
                    <tr key={k} className="border-b border-border/60 last:border-0 hover:bg-secondary/40">
                      <td className="px-4 py-2">
                        <input type="checkbox" checked={marcadas.has(k)} onChange={() => alternar(k)} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {WEEKDAYS_SHORT[weekday(s.date)]} {dataBR(s.date)}
                      </td>
                      {imovel === "todos" && <td className="px-2 py-2">{nome.get(s.listing_id) ?? "—"}</td>}
                      <td className="px-2 py-2 text-right text-muted-foreground">{brl(s.atual)}</td>
                      <td className="px-2 py-2 text-right font-medium">
                        {brl(s.sugerido)}
                        {s.origem === "ia" && <Sparkles className="ml-1 inline h-3 w-3 text-[#8a6420]" />}
                      </td>
                      <td className={"px-2 py-2 text-right " + (s.variacao > 0 ? "text-emerald-700" : s.variacao < 0 ? "text-red-700" : "text-muted-foreground")}>
                        {s.variacao > 0 ? "+" : ""}
                        {s.variacao}%
                      </td>
                      <td className="px-2 py-2 text-center">
                        {s.estadiaAtual !== s.estadiaSugerida ? (
                          <span>
                            <span className="text-muted-foreground line-through">{s.estadiaAtual}</span> {s.estadiaSugerida}
                          </span>
                        ) : (
                          s.estadiaSugerida
                        )}
                      </td>
                      <td className="px-2 py-2 text-xs text-muted-foreground">{s.motivos.join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </main>
  );
}
