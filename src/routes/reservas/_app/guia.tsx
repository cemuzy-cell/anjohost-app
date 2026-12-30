import { createFileRoute } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar, CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { brl } from "@/modules/reservas/lib/dates";
import type { Guia, Imovel } from "@/modules/reservas/lib/hospedagem";
import { falhou, imoveis } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/guia")({
  head: () => ({ meta: [{ title: "Guia do hóspede · Reservas · Anjo Host" }] }),
  component: GuiaPage,
});

type Extra = { id: string; nome: string; descricao: string | null; preco: number; imoveis: string[]; ativo: boolean };
const CAMPOS: [keyof Guia, string, string, boolean][] = [
  ["endereco", "Endereço", "Rua, número, apartamento, bairro", false],
  ["como_chegar", "Como chegar", "Referências, estacionamento, transporte", true],
  ["acesso", "Como entrar", "Portaria, senha da fechadura, cofre de chaves…", true],
  ["wifi_rede", "Wi-Fi: rede", "", false],
  ["wifi_senha", "Wi-Fi: senha", "", false],
  ["regras", "Regras da casa", "Silêncio, fumo, pets, visitas…", true],
  ["checkout", "Na saída", "Onde deixar as chaves, lixo, ar-condicionado…", true],
  ["contato", "WhatsApp do anfitrião", "se vazio, usa o telefone do cadastro da empresa", false],
];

function GuiaPage() {
  const [ims, setIms] = useState<Imovel[] | null>(null);
  const [sel, setSel] = useState<string>("");
  const [guia, setGuia] = useState<Guia>({});
  const [extras, setExtras] = useState<Extra[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [i, { data, error }] = await Promise.all([imoveis(), db.from("hosp_extras").select("*").order("created_at")]);
      falhou(error);
      const ativos = i.filter((x) => x.active);
      setIms(ativos);
      setExtras(((data ?? []) as Extra[]).map((e) => ({ ...e, preco: Number(e.preco) })));
      setSel((s) => s || ativos[0]?.id || "");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    const i = ims?.find((x) => x.id === sel);
    setGuia(i?.guia ?? {});
    setToken(null);
    if (sel) void db.from("ch_bookings").select("guia_token").eq("listing_id", sel).neq("status", "cancelada").order("check_in", { ascending: false }).limit(1).then(({ data }: { data: { guia_token: string }[] | null }) => setToken(data?.[0]?.guia_token ?? null));
  }, [sel, ims]);

  async function salvar() {
    setSalvando(true);
    const { error } = await db.from("ch_listings").update({ guia }).eq("id", sel);
    setSalvando(false);
    if (error) return void toast.error(error.message);
    toast.success("Guia salvo");
    setIms((l) => (l ?? []).map((x) => (x.id === sel ? { ...x, guia } : x)));
  }

  async function copiarDe(origem: string) {
    const o = ims?.find((x) => x.id === origem);
    if (!o) return;
    setGuia({ ...o.guia, endereco: guia.endereco, acesso: guia.acesso, wifi_rede: guia.wifi_rede, wifi_senha: guia.wifi_senha });
    toast.message("Regras, saída, contato e dicas copiados. Confira e salve.");
  }

  if (!ims) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const recs = Array.isArray(guia.recomendacoes) ? guia.recomendacoes : [];

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho titulo="Guia do hóspede" descricao="Cada reserva tem um link próprio com endereço, acesso, Wi-Fi, regras, dicas do bairro e extras para pedir. O link entra nas mensagens pela variável {link_guia}." />
      <Tabs defaultValue="guia">
        <TabsList><TabsTrigger value="guia">Guia por imóvel</TabsTrigger><TabsTrigger value="extras">Extras ({extras.length})</TabsTrigger></TabsList>

        <TabsContent value="guia" className="mt-4">
          {!ims.length ? <Cartao><Vazio>Cadastre imóveis no Calendário primeiro.</Vazio></Cartao> : (
            <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
              <Cartao
                titulo={<select value={sel} onChange={(e) => setSel(e.target.value)} className="h-9 rounded-lg border border-border bg-card px-2 font-sans text-sm">{ims.map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}</select>}
                acao={<Button onClick={() => void salvar()} disabled={salvando}>{salvando ? "Salvando…" : "Salvar guia"}</Button>}
              >
                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  {CAMPOS.map(([k, label, ph, longo]) => (
                    <div key={k} className={"space-y-1.5 " + (longo ? "sm:col-span-2" : "")}>
                      <Label className="text-[13px]">{label}</Label>
                      {longo ? <Textarea rows={3} placeholder={ph} value={(guia[k] as string) ?? ""} onChange={(e) => setGuia({ ...guia, [k]: e.target.value })} /> : <Input placeholder={ph} value={(guia[k] as string) ?? ""} onChange={(e) => setGuia({ ...guia, [k]: e.target.value })} />}
                    </div>
                  ))}
                  <div className="space-y-2 sm:col-span-2">
                    <div className="flex items-center justify-between"><Label className="text-[13px]">Dicas do bairro</Label><Button size="sm" variant="outline" className="gap-1" onClick={() => setGuia({ ...guia, recomendacoes: [...recs, { nome: "", tipo: "Restaurante" }] })}><Plus className="h-3.5 w-3.5" /> Dica</Button></div>
                    {recs.map((r, i) => (
                      <div key={i} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_140px_auto]">
                        <Input placeholder="Nome" value={r.nome} onChange={(e) => setGuia({ ...guia, recomendacoes: recs.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} />
                        <select value={r.tipo} onChange={(e) => setGuia({ ...guia, recomendacoes: recs.map((x, j) => (j === i ? { ...x, tipo: e.target.value } : x)) })} className="h-10 rounded-lg border border-input bg-background px-2 text-sm">{["Restaurante", "Café", "Mercado", "Farmácia", "Praia", "Passeio", "Bar", "Outro"].map((t) => <option key={t}>{t}</option>)}</select>
                        <Button size="icon" variant="ghost" onClick={() => setGuia({ ...guia, recomendacoes: recs.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Button>
                        <Input className="sm:col-span-2" placeholder="Por que vale a pena (opcional)" value={r.descricao ?? ""} onChange={(e) => setGuia({ ...guia, recomendacoes: recs.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)) })} />
                        <Input placeholder="Link (opcional)" value={r.link ?? ""} onChange={(e) => setGuia({ ...guia, recomendacoes: recs.map((x, j) => (j === i ? { ...x, link: e.target.value } : x)) })} />
                      </div>
                    ))}
                  </div>
                </div>
              </Cartao>
              <div className="space-y-4">
                <Cartao titulo="Ver como o hóspede">
                  <div className="space-y-3 p-5 text-sm">
                    {token ? <a href={`/h/${token}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-primary underline"><ExternalLink className="h-4 w-4" /> Abrir o guia da última reserva</a> : <p className="text-muted-foreground">Crie uma reserva neste imóvel para ver o guia pronto.</p>}
                    <p className="text-xs text-muted-foreground">Salve antes de abrir para ver as mudanças.</p>
                  </div>
                </Cartao>
                {ims.length > 1 && (
                  <Cartao titulo="Copiar de outro imóvel">
                    <div className="p-5">
                      <select onChange={(e) => e.target.value && void copiarDe(e.target.value)} defaultValue="" className="h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"><option value="">Escolha…</option>{ims.filter((i) => i.id !== sel).map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}</select>
                      <p className="mt-2 text-xs text-muted-foreground">Copia regras, saída, contato e dicas; mantém endereço, acesso e Wi-Fi deste imóvel.</p>
                    </div>
                  </Cartao>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="extras" className="mt-4">
          <Cartao titulo="Extras que o hóspede pode pedir" acao={<Button size="sm" className="gap-1.5" onClick={async () => { const { error } = await db.from("hosp_extras").insert({ nome: "Novo extra", preco: 0 }); if (error) toast.error(error.message); else void carregar(); }}><Plus className="h-4 w-4" /> Novo extra</Button>}>
            {!extras.length ? <Vazio>Exemplos: check-in antecipado, check-out tardio, transfer do aeroporto, cesta de café da manhã, limpeza extra, berço.</Vazio> : (
              <ul className="divide-y divide-border">
                {extras.map((e) => (
                  <li key={e.id} className="grid items-center gap-2 px-5 py-3 sm:grid-cols-[auto_1fr_2fr_120px_auto]">
                    <SwitchSalvar valor={e.ativo} onSalvar={async (v) => { const { error } = await db.from("hosp_extras").update({ ativo: v }).eq("id", e.id); if (error) throw new Error(error.message); void carregar(); }} />
                    <CampoSalvar valor={e.nome} onSalvar={async (v) => { const { error } = await db.from("hosp_extras").update({ nome: v }).eq("id", e.id); if (error) throw new Error(error.message); }} />
                    <CampoSalvar valor={e.descricao ?? ""} placeholder="Descrição curta" onSalvar={async (v) => { const { error } = await db.from("hosp_extras").update({ descricao: v || null }).eq("id", e.id); if (error) throw new Error(error.message); }} />
                    <CampoSalvar valor={String(e.preco)} inputMode="decimal" title={brl(e.preco, 2)} validar={(t) => (t.trim() === "" || Number.isFinite(Number(t.replace(",", "."))) ? null : "Valor inválido")} onSalvar={async (v) => { const { error } = await db.from("hosp_extras").update({ preco: Number(v.replace(",", ".")) || 0 }).eq("id", e.id); if (error) throw new Error(error.message); }} />
                    <Button size="icon" variant="ghost" onClick={async () => { await db.from("hosp_extras").delete().eq("id", e.id); void carregar(); }}><Trash2 className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
            <p className="px-5 py-3 text-xs text-muted-foreground">O pedido chega em Hóspedes › Pedidos de extras e o hóspede é levado ao seu WhatsApp para combinar. O pagamento é combinado direto com você.</p>
          </Cartao>
        </TabsContent>
      </Tabs>
    </main>
  );
}
