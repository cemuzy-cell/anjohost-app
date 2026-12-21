import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Loader2, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { sugerirRespostaAvaliacao } from "@/modules/reservas/lib/agente.functions";
import { useAcesso } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Cabecalho, Cartao, Vazio } from "@/modules/reservas/components/ReservasNav";
import { CHANNELS, channelInfo, db } from "@/modules/reservas/lib/db";
import { todayKey } from "@/modules/reservas/lib/dates";
import type { Imovel } from "@/modules/reservas/lib/hospedagem";
import { dataBR, falhou, imoveis } from "@/modules/reservas/lib/operacao";

export const Route = createFileRoute("/reservas/_app/avaliacoes")({
  head: () => ({ meta: [{ title: "Avaliações · Reservas · Anjo Host" }] }),
  component: AvaliacoesPage,
});

type Avaliacao = { id: string; listing_id: string | null; canal: string; hospede: string | null; nota: number; escala: 5 | 10; comentario: string | null; resposta: string | null; respondida_em: string | null; data: string };

/** Nota em escala 0-5 para comparar canais. */
const em5 = (a: Avaliacao) => (a.escala === 10 ? a.nota / 2 : a.nota);

function sugestao(a: Avaliacao, imovel: string): string {
  const nome = (a.hospede ?? "").split(" ")[0];
  const oi = nome ? `${nome}, ` : "";
  const n = em5(a);
  if (n >= 4.5) return `${oi}muito obrigado pela avaliação! Ficamos felizes que a estadia no ${imovel} tenha sido tão boa. Você será sempre bem-vindo(a) de volta.`;
  if (n >= 3.5) return `${oi}obrigado por se hospedar no ${imovel} e pelo retorno. Anotamos seus comentários para deixar a próxima estadia ainda melhor. Esperamos receber você de novo.`;
  return `${oi}obrigado pelo retorno e lamentamos que a estadia no ${imovel} não tenha sido como esperado. Já estamos tratando os pontos que você trouxe. Se quiser, fale com a gente diretamente para entendermos melhor.`;
}

function AvaliacoesPage() {
  const [lista, setLista] = useState<Avaliacao[] | null>(null);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [nova, setNova] = useState<Omit<Avaliacao, "id" | "resposta" | "respondida_em"> | null>(null);
  const [respondendo, setRespondendo] = useState<Avaliacao | null>(null);
  const [texto, setTexto] = useState("");
  const [gerandoIa, setGerandoIa] = useState(false);
  const acesso = useAcesso();
  const comIa = !acesso || acesso.blocos.includes("ia");
  async function gerarComIa() {
    if (!respondendo) return;
    setGerandoIa(true);
    try {
      const r = await sugerirRespostaAvaliacao({ data: { avaliacaoId: respondendo.id } });
      if (r.ok) setTexto(r.texto);
      else toast.error(r.error);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar.");
    } finally {
      setGerandoIa(false);
    }
  }
  const [filtro, setFiltro] = useState<"todas" | "sem_resposta" | "baixas">("todas");

  const carregar = useCallback(async () => {
    try {
      const [{ data, error }, i] = await Promise.all([db.from("avaliacoes").select("*").order("data", { ascending: false }), imoveis()]);
      falhou(error);
      setLista(((data ?? []) as Avaliacao[]).map((a) => ({ ...a, nota: Number(a.nota) })));
      setIms(i);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nome = useMemo(() => new Map(ims.map((i) => [i.id, i.short_name || i.name])), [ims]);
  const todas = lista ?? [];
  const media = todas.length ? todas.reduce((s, a) => s + em5(a), 0) / todas.length : 0;
  const porCanal = Object.entries(
    todas.reduce<Record<string, number[]>>((acc, a) => ((acc[a.canal] ??= []).push(em5(a)), acc), {}),
  ).map(([c, ns]) => ({ c, media: ns.reduce((s, n) => s + n, 0) / ns.length, n: ns.length }));
  const porImovel = Object.entries(
    todas.reduce<Record<string, number[]>>((acc, a) => ((acc[a.listing_id ?? ""] ??= []).push(em5(a)), acc), {}),
  ).map(([id, ns]) => ({ nome: nome.get(id) ?? "Sem imóvel", media: ns.reduce((s, n) => s + n, 0) / ns.length, n: ns.length })).sort((a, b) => a.media - b.media);
  const visiveis = todas.filter((a) => filtro === "todas" || (filtro === "sem_resposta" ? !a.resposta : em5(a) < 4));

  async function salvarNova() {
    if (!nova) return;
    const { error } = await db.from("avaliacoes").insert({ ...nova, listing_id: nova.listing_id || null });
    if (error) return void toast.error(error.message);
    setNova(null);
    void carregar();
  }

  if (!lista) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Avaliações"
        descricao="Acompanhe as notas por canal e por imóvel e responda rápido. Cada avaliação vem com uma resposta sugerida que você ajusta e cola no canal."
        acoes={<Button className="gap-2" onClick={() => setNova({ listing_id: ims[0]?.id ?? null, canal: "airbnb", hospede: "", nota: 5, escala: 5, comentario: "", data: todayKey() })}><Plus className="h-4 w-4" /> Registrar avaliação</Button>}
      />
      <div className="mb-6 grid gap-3 md:grid-cols-[220px_1fr_1fr]">
        <div className="rounded-2xl border border-border bg-primary p-5 text-primary-foreground">
          <p className="text-xs text-primary-foreground/70">Média geral</p>
          <p className="mt-1 flex items-center gap-2 font-display text-4xl font-semibold text-[#D3A85B]">{media ? media.toFixed(2) : "—"} <Star className="h-6 w-6 fill-current" /></p>
          <p className="text-xs text-primary-foreground/70">{todas.length} avaliação(ões) · {todas.filter((a) => !a.resposta).length} sem resposta</p>
        </div>
        <Cartao titulo="Por canal">
          {!porCanal.length ? <Vazio>—</Vazio> : <ul className="space-y-1.5 px-5 py-3 text-sm">{porCanal.map((x) => <li key={x.c} className="flex justify-between"><span>{channelInfo(x.c).label}</span><span className="tabular-nums">{x.media.toFixed(2)} · {x.n}</span></li>)}</ul>}
        </Cartao>
        <Cartao titulo="Imóveis com menor nota">
          {!porImovel.length ? <Vazio>—</Vazio> : <ul className="space-y-1.5 px-5 py-3 text-sm">{porImovel.slice(0, 5).map((x) => <li key={x.nome} className="flex justify-between"><span>{x.nome}</span><span className={"tabular-nums " + (x.media < 4.5 ? "text-destructive" : "")}>{x.media.toFixed(2)} · {x.n}</span></li>)}</ul>}
        </Cartao>
      </div>

      <div className="mb-3 grid w-fit grid-cols-3 gap-1 rounded-xl bg-secondary p-1 text-sm">
        {([["todas", "Todas"], ["sem_resposta", "Sem resposta"], ["baixas", "Abaixo de 4"]] as const).map(([k, l]) => <button key={k} onClick={() => setFiltro(k)} className={"rounded-lg px-3 py-1.5 " + (filtro === k ? "bg-card shadow-sm" : "text-muted-foreground")}>{l}</button>)}
      </div>
      <Cartao>
        {!visiveis.length ? <Vazio>Nenhuma avaliação aqui. Registre as avaliações recebidas nos canais para acompanhar.</Vazio> : (
          <ul className="divide-y divide-border">
            {visiveis.map((a) => (
              <li key={a.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={"flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold " + (em5(a) >= 4.5 ? "bg-[#2F8F5B]/12 text-[#2F8F5B]" : em5(a) >= 4 ? "bg-secondary" : "bg-destructive/10 text-destructive")}><Star className="h-3 w-3 fill-current" /> {a.nota}/{a.escala}</span>
                  <span className="font-medium">{a.hospede || "Hóspede"}</span>
                  <span className="text-sm text-muted-foreground">· {a.listing_id ? nome.get(a.listing_id) : "—"} · {dataBR(a.data)}</span>
                  <span className={"ml-auto rounded-full px-2 py-0.5 text-[11px] " + channelInfo(a.canal).className}>{channelInfo(a.canal).label}</span>
                  <Button size="icon" variant="ghost" title="Apagar" onClick={async () => { const { error } = await db.from("avaliacoes").delete().eq("id", a.id); if (error) toast.error(error.message); else void carregar(); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
                {a.comentario && <p className="mt-2 text-sm">{a.comentario}</p>}
                {a.resposta ? (
                  <p className="mt-2 rounded-xl bg-secondary/60 p-3 text-sm"><span className="font-medium">Resposta:</span> {a.resposta}</p>
                ) : (
                  <Button size="sm" variant="outline" className="mt-2" onClick={() => { setRespondendo(a); setTexto(sugestao(a, a.listing_id ? nome.get(a.listing_id) ?? "apartamento" : "apartamento")); }}>Responder</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Dialog open={!!respondendo} onOpenChange={(o) => !o && setRespondendo(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Responder avaliação</DialogTitle></DialogHeader>
          <div className="flex items-start justify-between gap-3"><p className="text-sm text-muted-foreground">Resposta sugerida conforme a nota. Ajuste, copie e publique no canal; depois salve aqui.</p>{comIa && <Button size="sm" variant="outline" className="shrink-0 gap-1.5" disabled={gerandoIa} onClick={() => void gerarComIa()}>{gerandoIa ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Escrever com IA</Button>}</div>
          <Textarea rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" className="gap-1.5" onClick={() => { void navigator.clipboard.writeText(texto); toast.success("Copiada"); }}><Copy className="h-4 w-4" /> Copiar</Button>
            <Button onClick={async () => { if (!respondendo) return; const { error } = await db.from("avaliacoes").update({ resposta: texto, respondida_em: new Date().toISOString() }).eq("id", respondendo.id); if (error) toast.error(error.message); else { setRespondendo(null); void carregar(); } }}>Salvar como respondida</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!nova} onOpenChange={(o) => !o && setNova(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Registrar avaliação</DialogTitle></DialogHeader>
          {nova && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Imóvel"><select value={nova.listing_id ?? ""} onChange={(e) => setNova({ ...nova, listing_id: e.target.value || null })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">{ims.map((i) => <option key={i.id} value={i.id}>{i.short_name || i.name}</option>)}</select></Campo>
                <Campo label="Canal"><select value={nova.canal} onChange={(e) => setNova({ ...nova, canal: e.target.value, escala: e.target.value === "booking" ? 10 : 5 })} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm">{Object.entries(CHANNELS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</select></Campo>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Campo label="Hóspede"><Input value={nova.hospede ?? ""} onChange={(e) => setNova({ ...nova, hospede: e.target.value })} /></Campo>
                <Campo label={`Nota (0-${nova.escala})`}><Input type="number" step="0.1" min={0} max={nova.escala} value={nova.nota} onChange={(e) => setNova({ ...nova, nota: Number(e.target.value) })} /></Campo>
                <Campo label="Data"><Input type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></Campo>
              </div>
              <Campo label="Comentário"><Textarea rows={4} value={nova.comentario ?? ""} onChange={(e) => setNova({ ...nova, comentario: e.target.value })} /></Campo>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setNova(null)}>Cancelar</Button><Button onClick={() => void salvarNova()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
