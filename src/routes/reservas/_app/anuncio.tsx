import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AvisoIa, Cabecalho, Cartao, Vazio, selectCls } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { dataBR, imoveis } from "@/modules/reservas/lib/operacao";
import { CANAIS_ANUNCIO, LIMITE_TITULO, type CanalAnuncio, type Revisao } from "@/modules/reservas/lib/anuncio";
import { statusIa } from "@/modules/reservas/lib/agente.functions";
import { revisarAnuncio } from "@/modules/reservas/lib/agentes.functions";
import type { Imovel } from "@/modules/reservas/lib/hospedagem";

export const Route = createFileRoute("/reservas/_app/anuncio")({
  head: () => ({ meta: [{ title: "Anúncio IA · Reservas · Anjo Host" }] }),
  component: AnuncioPage,
});

type Foto = { url: string; data: string };

/** Reduz a foto para no maximo 1280 px e JPEG, para enviar leve a IA. */
async function prepararFoto(file: File): Promise<Foto> {
  const bmp = await createImageBitmap(file);
  const escala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.8);
  return { url, data: url.split(",")[1] ?? "" };
}

type Anterior = { id: string; listing_id: string | null; canal: string; titulo: string | null; nota: number | null; revisao: Revisao; created_at: string };

function AnuncioPage() {
  const [provedor, setProvedor] = useState<string | null | undefined>(undefined);
  const [ims, setIms] = useState<Imovel[]>([]);
  const [imovelId, setImovelId] = useState("");
  const [canal, setCanal] = useState<CanalAnuncio>("airbnb");
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [comodidades, setComodidades] = useState("");
  const [local, setLocal] = useState("");
  const [publico, setPublico] = useState("");
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [rev, setRev] = useState<Revisao | null>(null);
  const [revFotos, setRevFotos] = useState<Foto[]>([]);
  const [gerando, setGerando] = useState(false);
  const [anteriores, setAnteriores] = useState<Anterior[]>([]);

  async function carregarAnteriores() {
    const { data } = await db.from("ia_anuncios").select("id,listing_id,canal,titulo,nota,revisao,created_at").order("created_at", { ascending: false }).limit(20);
    setAnteriores((data ?? []) as Anterior[]);
  }

  useEffect(() => {
    statusIa()
      .then((s) => setProvedor(s.provedor))
      .catch(() => setProvedor(null));
    void imoveis().then(setIms).catch(() => undefined);
    void carregarAnteriores();
  }, []);

  const nome = useMemo(() => new Map(ims.map((i) => [i.id, i.short_name || i.name])), [ims]);

  async function adicionar(files: FileList | null) {
    if (!files) return;
    const novas = [...files].filter((f) => f.type.startsWith("image/")).slice(0, 12 - fotos.length);
    try {
      const prontas = await Promise.all(novas.map(prepararFoto));
      setFotos((f) => [...f, ...prontas].slice(0, 12));
    } catch {
      toast.error("Não consegui abrir uma das fotos.");
    }
  }

  async function gerar() {
    setGerando(true);
    try {
      const r = await revisarAnuncio({
        data: { listingId: imovelId || null, canal, titulo, descricao, comodidades, local, publico, fotos: fotos.map((f) => ({ media_type: "image/jpeg" as const, data: f.data })) },
      });
      if (!r.ok) return void toast.error(r.error);
      setRev(r.revisao);
      setRevFotos(fotos);
      void carregarAnteriores();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "A IA não respondeu");
    } finally {
      setGerando(false);
    }
  }

  const copiar = (t: string) => {
    void navigator.clipboard.writeText(t);
    toast.success("Copiado");
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Cabecalho
        titulo="Anúncio IA"
        descricao="Cole o título e a descrição do anúncio e envie as fotos. O agente dá uma nota, sugere títulos dentro do limite do canal, reescreve a descrição, avalia cada foto e diz qual deve ser a capa."
      />
      <AvisoIa provedor={provedor} />

      <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
        <Cartao titulo="Anúncio atual">
          <div className="space-y-3 p-5">
            <div className="grid grid-cols-2 gap-3">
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
              <div className="space-y-1.5">
                <Label>Canal</Label>
                <select className={selectCls} value={canal} onChange={(e) => setCanal(e.target.value as CanalAnuncio)}>
                  {Object.entries(CANAIS_ANUNCIO).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Título</Label>
              <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                {titulo.length}/{LIMITE_TITULO[canal]} caracteres
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea rows={6} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Bairro e o que tem perto</Label>
              <Input value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Copacabana, 1 quadra da praia, metrô Siqueira Campos" />
            </div>
            <div className="space-y-1.5">
              <Label>Comodidades</Label>
              <Input value={comodidades} onChange={(e) => setComodidades(e.target.value)} placeholder="Ar-condicionado, Wi-Fi 500 MB, varanda, vaga" />
            </div>
            <div className="space-y-1.5">
              <Label>Quem você quer atrair</Label>
              <Input value={publico} onChange={(e) => setPublico(e.target.value)} placeholder="Casais, famílias, trabalho remoto…" />
            </div>
            <div className="space-y-1.5">
              <Label>Fotos (até 12, na ordem do anúncio)</Label>
              <div className="grid grid-cols-4 gap-2">
                {fotos.map((f, i) => (
                  <div key={i} className="relative">
                    <img src={f.url} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
                    <button className="absolute right-1 top-1 rounded bg-black/60 p-0.5 text-white" onClick={() => setFotos((x) => x.filter((_, j) => j !== i))} aria-label="Remover foto">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {fotos.length < 12 && (
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:bg-secondary">
                    <ImagePlus className="mb-1 h-5 w-5" /> Adicionar
                    <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void adicionar(e.target.files)} />
                  </label>
                )}
              </div>
            </div>
            <Button className="w-full" onClick={gerar} disabled={gerando || provedor === null}>
              {gerando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />} Revisar anúncio
            </Button>
          </div>
        </Cartao>

        <div className="space-y-4">
          {!rev ? (
            <Cartao titulo="Revisões anteriores">
              {!anteriores.length ? (
                <Vazio>A revisão aparece aqui.</Vazio>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {anteriores.map((a) => (
                    <li key={a.id}>
                      <button className="w-full px-5 py-3 text-left hover:bg-secondary/50" onClick={() => setRev(a.revisao)}>
                        <span className="font-medium">
                          Nota {a.nota ?? "—"} · {a.listing_id ? nome.get(a.listing_id) ?? "—" : "sem imóvel"}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {dataBR(a.created_at.slice(0, 10))} · {CANAIS_ANUNCIO[a.canal as CanalAnuncio] ?? a.canal} · {a.titulo || "sem título"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          ) : (
            <>
              <Cartao titulo={`Nota ${rev.nota}/10`} acao={<Button size="sm" variant="ghost" onClick={() => setRev(null)}>Fechar</Button>}>
                <p className="p-5 text-sm">{rev.resumo}</p>
              </Cartao>
              <Cartao titulo="Títulos sugeridos">
                <ul className="divide-y divide-border text-sm">
                  {rev.titulos.map((t, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <span>
                        {t} <span className="text-xs text-muted-foreground">({t.length})</span>
                      </span>
                      <Button size="sm" variant="ghost" onClick={() => copiar(t)}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </Cartao>
              <Cartao titulo="Descrição nova" acao={<Button size="sm" variant="outline" onClick={() => copiar(rev.descricao)}><Copy className="mr-1 h-3.5 w-3.5" /> Copiar</Button>}>
                <p className="whitespace-pre-wrap p-5 text-sm">{rev.descricao}</p>
              </Cartao>
              <div className="grid gap-4 md:grid-cols-2">
                <Cartao titulo="O que melhorar">
                  <ol className="list-decimal space-y-1.5 py-4 pl-10 pr-5 text-sm">
                    {rev.melhorias.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ol>
                </Cartao>
                <Cartao titulo="Pontos fortes">
                  <ul className="list-disc space-y-1.5 py-4 pl-10 pr-5 text-sm">
                    {rev.pontosFortes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </Cartao>
              </div>
              {!!rev.fotos.length && (
                <Cartao titulo={rev.ordemFotos.length ? `Fotos · ordem sugerida: ${rev.ordemFotos.join(", ")}` : "Fotos"}>
                  <ul className="grid gap-3 p-5 sm:grid-cols-2">
                    {rev.fotos.map((f) => (
                      <li key={f.foto} className="flex gap-3 text-sm">
                        {revFotos[f.foto - 1] && <img src={revFotos[f.foto - 1]!.url} alt={`Foto ${f.foto}`} className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
                        <span>
                          <span className="font-medium">
                            Foto {f.foto} · {f.nota}/10
                            {rev.ordemFotos[0] === f.foto ? " · capa" : ""}
                          </span>
                          <span className="block text-muted-foreground">{f.comentario}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Cartao>
              )}
              {!!rev.fotosQueFaltam.length && (
                <Cartao titulo="Fotos que faltam">
                  <ul className="list-disc space-y-1.5 py-4 pl-10 pr-5 text-sm">
                    {rev.fotosQueFaltam.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </Cartao>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
