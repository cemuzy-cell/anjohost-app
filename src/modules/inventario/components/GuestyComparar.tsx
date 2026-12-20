import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Images, Link2, Plus, X } from "lucide-react";
import { compararGuesty, listarGuesty } from "@/modules/inventario/lib/guesty.functions";
import { hashFoto, distancia, MESMA_FOTO } from "@/modules/inventario/lib/foto-blob";
import type { Acomodacao } from "@/modules/inventario/lib/acomodacoes";
import { Foto } from "@/modules/inventario/components/Foto";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";

const thumb = (u: string) => u.replace("/image/upload/", "/image/upload/t_default_thumb/");
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function emLotes<T, R>(itens: T[], n: number, fn: (t: T) => Promise<R>) {
  const out: R[] = new Array(itens.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < itens.length) {
        const k = i++;
        out[k] = await fn(itens[k]!);
      }
    }),
  );
  return out;
}

export function GuestyComparar({ a, salvar }: { a: Acomodacao; salvar: (p: Partial<Acomodacao>) => Promise<boolean> }) {
  const comparar = useServerFn(compararGuesty);
  const qc = useQueryClient();
  const chave = ["guesty-comparar", a.id, a.guesty_id, a.fotos.length];
  const { data, isLoading, refetch } = useQuery({
    queryKey: chave,
    queryFn: () => comparar({ data: { id: a.id } }),
    staleTime: 5 * 60 * 1000,
  });
  const [vinculando, setVinculando] = useState(false);
  const [fotos, setFotos] = useState<{ soGuesty: string[]; soAqui: string[]; falhas: number } | null>(null);
  const [analisando, setAnalisando] = useState<string | null>(null);

  const item = data?.itens[0];
  const g = item?.guesty;

  async function compararFotos() {
    if (!data) return;
    setFotos(null);
    setAnalisando("Analisando fotos…");
    const total = a.fotos.length + data.guestyFotos.length;
    let feitos = 0;
    const passo = async (ref: string) => {
      const h = await hashFoto(ref);
      setAnalisando(`Analisando fotos… ${++feitos}/${total}`);
      return h;
    };
    const hm = await emLotes(a.fotos, 6, passo);
    const hg = await emLotes(data.guestyFotos.map(thumb), 6, passo);
    const parecida = (h: boolean[] | null, lista: (boolean[] | null)[]) => !!h && lista.some((x) => x && distancia(h, x) <= MESMA_FOTO);
    setFotos({
      soGuesty: data.guestyFotos.filter((_, i) => hg[i] && !parecida(hg[i]!, hm)),
      soAqui: a.fotos.filter((_, i) => hm[i] && !parecida(hm[i]!, hg)),
      falhas: [...hm, ...hg].filter((h) => !h).length,
    });
    setAnalisando(null);
  }

  async function adicionar(lista: string[]) {
    const novas = lista.filter((f) => !a.fotos.includes(f));
    if (!novas.length) return;
    if (await salvar({ fotos: [...a.fotos, ...novas] }))
      setFotos((f) => (f ? { ...f, soGuesty: f.soGuesty.filter((x) => !novas.includes(x)) } : f));
  }

  async function vincular(id: string | null) {
    if (await salvar({ guesty_id: id })) {
      setVinculando(false);
      setFotos(null);
      qc.invalidateQueries({ queryKey: ["guesty-painel"] });
    }
  }

  if (isLoading) return <div className="mb-6 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">Comparando com a Guesty…</div>;
  if (data?.erro)
    return <div className="mb-6 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">Guesty: {data.erro}</div>;

  const difs = item?.diferencas ?? [];
  const alerta = !g || difs.length > 0;

  return (
    <div className={`mb-6 rounded-2xl border p-4 ${alerta ? "border-brand/50 bg-brand/5" : "bg-card"}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {alerta ? <AlertTriangle className="h-5 w-5 shrink-0 text-brand" /> : <CheckCircle2 className="h-5 w-5 shrink-0 text-muted-foreground" />}
        <p className="flex-1 text-sm">
          {!g ? (
            <>Não encontrei esta acomodação na Guesty. Escolha o anúncio certo para comparar.</>
          ) : (
            <>
              <span className="font-semibold">Guesty: {g.nickname}</span>
              {!g.active && " (inativo)"} ·{" "}
              {difs.length ? `${difs.length} informação(ões) diferente(s)` : "informações iguais"}
              {item?.vinculoManual && <span className="text-muted-foreground"> · vinculado manualmente</span>}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {g && (
            <Button size="sm" onClick={compararFotos} disabled={!!analisando}>
              <Images className="h-4 w-4" /> {analisando ?? "Comparar fotos"}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setVinculando((v) => !v)}>
            <Link2 className="h-4 w-4" /> {g ? "Trocar anúncio" : "Vincular anúncio"}
          </Button>
        </div>
      </div>

      {vinculando && (
        <EscolherAnuncio
          apelido={a.apelido}
          manual={!!a.guesty_id}
          onEscolher={vincular}
          onFechar={() => setVinculando(false)}
        />
      )}

      {difs.length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-xl border bg-background">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2 font-medium">Campo</th>
                <th className="p-2 font-medium">Aqui no Memo</th>
                <th className="p-2 font-medium">Na Guesty</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {difs.map((d) => (
                <tr key={d.campo} className="align-top">
                  <td className="whitespace-nowrap p-2 font-medium">{d.campo}</td>
                  <td className="whitespace-pre-line break-words p-2">{d.memo}</td>
                  <td className="whitespace-pre-line break-words p-2">{d.guesty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {fotos && (
        <div className="mt-4 space-y-4">
          {!fotos.soGuesty.length && !fotos.soAqui.length ? (
            <p className="text-sm font-medium">As fotos daqui e da Guesty são as mesmas.</p>
          ) : null}
          {fotos.falhas > 0 && <p className="text-xs text-muted-foreground">{fotos.falhas} foto(s) não puderam ser analisadas.</p>}
          {fotos.soGuesty.length > 0 && (
            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">Só na Guesty · {fotos.soGuesty.length}</h4>
                <Button size="sm" variant="outline" onClick={() => adicionar(fotos.soGuesty)}>
                  <Plus className="h-4 w-4" /> Adicionar todas aqui
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2 md:grid-cols-5">
                {fotos.soGuesty.map((f) => (
                  <div key={f} className="group relative overflow-hidden rounded-lg border">
                    <img src={thumb(f)} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <button
                      onClick={() => adicionar([f])}
                      className="absolute inset-x-0 bottom-0 bg-ink/70 py-1 text-xs text-ink-foreground opacity-0 transition group-hover:opacity-100"
                    >
                      Adicionar aqui
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          {fotos.soAqui.length > 0 && (
            <section>
              <h4 className="mb-2 text-sm font-semibold">Só aqui no Memo (faltam na Guesty) · {fotos.soAqui.length}</h4>
              <div className="grid grid-cols-3 gap-2 md:grid-cols-5">
                {fotos.soAqui.map((f) => (
                  <div key={f} className="overflow-hidden rounded-lg border">
                    <Foto src={f} className="aspect-[4/3] w-full" />
                  </div>
                ))}
              </div>
            </section>
          )}
          <button onClick={() => { setFotos(null); refetch(); }} className="text-xs text-muted-foreground underline">
            Fechar comparação de fotos
          </button>
        </div>
      )}
    </div>
  );
}

function EscolherAnuncio({
  apelido,
  manual,
  onEscolher,
  onFechar,
}: {
  apelido: string;
  manual: boolean;
  onEscolher: (id: string | null) => void;
  onFechar: () => void;
}) {
  const listar = useServerFn(listarGuesty);
  const { data, isLoading } = useQuery({ queryKey: ["guesty-anuncios"], queryFn: () => listar(), staleTime: 10 * 60 * 1000 });
  const [busca, setBusca] = useState(apelido.replace(/^copa\s+/i, "").split(" ")[0] ?? "");
  const q = norm(busca.trim());
  const lista = (data?.anuncios ?? []).filter((x) => !q || norm(`${x.nome} ${x.titulo}`).includes(q)).slice(0, 30);
  return (
    <div className="mt-3 rounded-xl border bg-background p-3">
      <div className="mb-2 flex items-center gap-2">
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar anúncio na Guesty" autoFocus />
        <Button variant="ghost" size="icon" onClick={onFechar}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      {manual && (
        <button onClick={() => onEscolher(null)} className="mb-2 text-xs text-muted-foreground underline">
          Voltar ao vínculo automático (pelo apelido)
        </button>
      )}
      {isLoading ? (
        <p className="p-2 text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <ul className="max-h-64 divide-y overflow-auto">
          {lista.map((x) => (
            <li key={x.id}>
              <button onClick={() => onEscolher(x.id)} className="w-full p-2 text-left text-sm hover:bg-accent">
                <span className="font-medium">{x.nome || x.titulo}</span> <span className="text-muted-foreground">· {x.codigo}</span>
                <span className="block text-xs text-muted-foreground">{x.titulo}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
