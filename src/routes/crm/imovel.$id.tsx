import { createFileRoute, notFound } from "@tanstack/react-router";
import { RodapeAnjohost } from "@/modules/crm/components/rodape-anjohost";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Bath, BedDouble, Car, ExternalLink, MapPin, MessageCircle, Ruler } from "lucide-react";
import { getAnuncioPublico } from "@/modules/crm/lib/anuncio-publico.functions";
import { Button } from "@/modules/crm/components/ui/button";
import { PrecosAssinatura } from "@/modules/crm/components/precos-assinatura";
import { resumoPreco } from "@/modules/crm/lib/assinatura";
import logo from "@/assets/anjohost-logo.svg";

const brl = (v: number | null) => (v == null ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));

export const Route = createFileRoute("/crm/imovel/$id")({
  loader: async ({ params }) => {
    const a = await getAnuncioPublico({ data: { id: params.id } });
    if (!a) throw notFound();
    return a;
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.titulo} — ${loaderData.bairro} | Anjo Host` : "Imóvel | Anjo Host";
    const d = loaderData ? `${loaderData.tipo_imovel} em ${loaderData.bairro}${loaderData.valor ? ` · ${brl(loaderData.valor)}` : ""}` : "Imóvel à venda Anjo Host";
    const img = loaderData?.fotos?.[0];
    return {
      meta: [
        { title: t }, { name: "description", content: d },
        { property: "og:title", content: t }, { property: "og:description", content: d },
        { property: "og:type", content: "website" }, { name: "twitter:card", content: img ? "summary_large_image" : "summary" },
        ...(img ? [{ property: "og:image", content: img }, { name: "twitter:image", content: img }] : []),
      ],
    };
  },
  notFoundComponent: () => <div className="p-10 text-center text-muted-foreground">Anúncio não encontrado ou indisponível.</div>,
  errorComponent: () => <div className="p-10 text-center text-muted-foreground">Não foi possível carregar o anúncio.</div>,
  component: ImovelPage,
});

function ImovelPage() {
  const a = Route.useLoaderData() as NonNullable<Awaited<ReturnType<typeof getAnuncioPublico>>>;
  const [i, setI] = useState(0);
  const zap = a.contato_whatsapp?.replace(/\D/g, "");
  const specs = [
    a.quartos != null && { icon: BedDouble, t: `${a.quartos} quartos${a.suites ? ` (${a.suites} suítes)` : ""}` },
    a.banheiros != null && { icon: Bath, t: `${a.banheiros} banheiros` },
    a.vagas != null && { icon: Car, t: `${a.vagas} vagas` },
    a.area != null && { icon: Ruler, t: `${a.area} m²` },
  ].filter(Boolean) as { icon: typeof Bath; t: string }[];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card px-6 py-4"><img src={logo} alt="Anjo Host" className="object-contain h-8" /></header>
      <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        {a.fotos.length > 0 && (
          <div className="space-y-2">
            <div className="relative">
              <img src={a.fotos[i]} alt={a.titulo} className="aspect-video w-full rounded-xl object-cover" />
              {a.fotos.length > 1 && (
                <>
                  <button aria-label="Foto anterior" onClick={() => setI((i - 1 + a.fotos.length) % a.fotos.length)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-2 shadow hover:bg-background"><ChevronLeft className="h-6 w-6" /></button>
                  <button aria-label="Próxima foto" onClick={() => setI((i + 1) % a.fotos.length)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-background/85 p-2 shadow hover:bg-background"><ChevronRight className="h-6 w-6" /></button>
                  <span className="absolute bottom-3 right-3 rounded-full bg-background/85 px-2 py-0.5 text-xs">{i + 1} / {a.fotos.length}</span>
                </>
              )}
            </div>
            {a.fotos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {a.fotos.map((f: string, k: number) => (
                  <button key={f} onClick={() => setI(k)} className={`shrink-0 overflow-hidden rounded-md border-2 ${k === i ? "border-primary" : "border-transparent"}`}>
                    <img src={f} alt="" className="h-16 w-24 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div>
          <span className="rounded bg-accent px-2 py-0.5 text-xs font-medium uppercase text-accent-foreground">{a.tipo_imovel}</span>
          <h1 className="mt-2 text-3xl font-semibold">{a.titulo}</h1>
          <p className="mt-1 flex items-center gap-1 text-muted-foreground"><MapPin className="h-4 w-4" />{a.endereco ? `${a.endereco} · ` : ""}{a.bairro}</p>
          <p className="mt-3 font-display text-3xl font-semibold text-primary">{resumoPreco(a.modalidade, a.valores_mensais, a.valor)}</p>
          {a.rendimento_mensal != null && (
            <p className="mt-3 inline-block rounded-lg bg-accent px-3 py-2 text-sm text-accent-foreground">
              Rendimento mensal estimado (short stay / Airbnb): <strong>{brl(a.rendimento_mensal)}</strong>
            </p>
          )}
          <div className="mt-1 flex gap-4 text-sm text-muted-foreground">
            {a.condominio != null && <span>Condomínio {brl(a.condominio)}</span>}
            {a.iptu != null && <span>IPTU {brl(a.iptu)}</span>}
          </div>
        </div>
        {a.modalidade === "assinatura" && <PrecosAssinatura valores={a.valores_mensais} />}
        {specs.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {specs.map((s) => <span key={s.t} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"><s.icon className="h-4 w-4 text-primary" />{s.t}</span>)}
          </div>
        )}
        {a.videos.length > 0 && <section><h2 className="mb-2 text-lg font-semibold">Vídeos do imóvel</h2><div className="grid gap-4 sm:grid-cols-2">{a.videos.map((src: string, k: number) => <video key={src} src={src} controls preload="metadata" aria-label={`Vídeo ${k + 1} do imóvel`} className="aspect-video w-full rounded-lg bg-muted" />)}</div></section>}
        {a.descricao && <section><h2 className="mb-2 text-lg font-semibold">Descrição</h2><p className="whitespace-pre-line text-muted-foreground">{a.descricao}</p></section>}
        {a.caracteristicas && <section><h2 className="mb-2 text-lg font-semibold">Características</h2><p className="whitespace-pre-line text-muted-foreground">{a.caracteristicas}</p></section>}
        <div className="flex flex-wrap gap-3 pb-10">
          <Button asChild size="lg"><a href={`https://wa.me/5511928106782?text=${encodeURIComponent(`Olá! Quero saber mais e marcar uma visita no imóvel: ${a.titulo}`)}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> Saiba mais e marque uma visita</a></Button>
          {zap && zap !== "5511928106782" && <Button variant="outline" asChild><a href={`https://wa.me/${zap}?text=${encodeURIComponent(`Olá! Tenho interesse no imóvel: ${a.titulo}`)}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> Falar no WhatsApp</a></Button>}
          {a.link && <Button variant="outline" asChild><a href={a.link} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Ver anúncio original</a></Button>}
        </div>
      </main>
      <RodapeAnjohost />
    </div>
  );
}
