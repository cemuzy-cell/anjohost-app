import { APP_URL } from "@/lib/app-url";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Image, Video, Link2, X, ArrowLeft, BedDouble, Copy, ExternalLink, MapPin, MessageCircle, Plus, Ruler, Search, Trash2 } from "lucide-react";
import { escolherCapa, VIDEO_BUCKET, VIDEO_MAX_BYTES, VIDEO_TYPES } from "@/modules/crm/lib/anuncio-media";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import type { Database } from "@/modules/crm/integrations/supabase/types";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import { Textarea } from "@/modules/crm/components/ui/textarea";
import { MODALIDADES, modalidadeInfo } from "@/modules/crm/lib/modalidades";
import { ENERGIA_ASSINATURA, MESES, moeda, resumoPreco, salvarValoresMensais } from "@/modules/crm/lib/assinatura";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/modules/crm/components/ui/dialog";

type Anuncio = Database["public"]["Tables"]["anuncios"]["Row"];

export const Route = createFileRoute("/crm/_authenticated/anuncios")({
  head: () => ({
    meta: [
      { title: "Anúncios de imóveis — Anjo Host CRM" },
      { name: "description", content: "Base de anúncios de imóveis à venda da Anjo Host para enviar aos clientes." },
      { property: "og:title", content: "Anúncios de imóveis — Anjo Host CRM" },
      { property: "og:description", content: "Base de anúncios de imóveis à venda da Anjo Host para enviar aos clientes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnunciosPage,
});

type Form = { titulo: string; bairro: string; endereco: string; tipo_imovel: string; quartos: string; suites: string; banheiros: string; vagas: string; area: string; valor: string; condominio: string; iptu: string; rendimento_mensal: string; link: string; descricao: string; caracteristicas: string; contato_whatsapp: string; fotos: string[]; videos: string[]; modalidade: string; valores_mensais: string[]; estado: string; cidade: string; condicao: string };
const empty: Form = { titulo: "", bairro: "", endereco: "", tipo_imovel: "Apartamento", quartos: "", suites: "", banheiros: "", vagas: "", area: "", valor: "", condominio: "", iptu: "", rendimento_mensal: "", link: "", descricao: "", caracteristicas: "", contato_whatsapp: "", fotos: [], videos: [], modalidade: "venda", valores_mensais: MESES.map(() => ""), estado: "RJ", cidade: "Rio de Janeiro", condicao: "usado" };
const BUCKET = "anuncios-fotos";
const linkPublico = (a: Anuncio) => `${window.location.origin}/crm/imovel/${a.id}`;
const brl = (v: number | null) => (v == null ? "" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));

function mensagem(a: Anuncio) {
  const partes = [`*${a.titulo}*`, modalidadeInfo(a.modalidade).label, `${a.tipo_imovel} em ${a.bairro}`];
  if (a.quartos) partes.push(`${a.quartos} quarto(s)`);
  if (a.area) partes.push(`${a.area} m²`);
  const preco = resumoPreco(a.modalidade, a.valores_mensais, a.valor);
  if (preco) partes.push(preco);
  if (a.modalidade === "assinatura") {
    a.valores_mensais.forEach((v, i) => { if (v != null) partes.push(`${MESES[i]}: ${moeda(v)}`); });
    partes.push(ENERGIA_ASSINATURA);
  }
  if (a.rendimento_mensal) partes.push(`Airbnb est. ${brl(Number(a.rendimento_mensal))}/mês`);
  return `${partes.join(" · ")}\nVeja fotos e detalhes: ${linkPublico(a)}`;
}

function AnunciosPage() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [editing, setEditing] = useState<Anuncio | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  const { data: anuncios = [], isLoading } = useQuery({
    queryKey: ["anuncios"],
    queryFn: async () => {
      const { data, error } = await supabase.from("anuncios").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\./g, "").replace(",", ".")));
      const payload = {
        // Generated numeric[] types omit nullable PostgreSQL array elements.
        valores_mensais: salvarValoresMensais(f.valores_mensais) as number[],
        titulo: f.titulo.trim(), bairro: f.bairro.trim(), estado: f.estado.trim().toUpperCase() || "RJ", cidade: f.cidade.trim() || "Rio de Janeiro", condicao: f.condicao, tipo_imovel: f.tipo_imovel.trim() || "Apartamento",
        quartos: num(f.quartos), suites: num(f.suites), banheiros: num(f.banheiros), vagas: num(f.vagas), area: num(f.area), valor: num(f.valor),
        condominio: num(f.condominio), iptu: num(f.iptu), rendimento_mensal: num(f.rendimento_mensal), endereco: f.endereco.trim() || null, caracteristicas: f.caracteristicas.trim() || null,
        contato_whatsapp: f.contato_whatsapp.trim() || null, modalidade: f.modalidade, fotos: f.fotos, videos: f.videos, link: f.link.trim(), descricao: f.descricao.trim() || null,
      };
      const { error } = editing
        ? await supabase.from("anuncios").update(payload).eq("id", editing.id)
        : await supabase.from("anuncios").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["anuncios"] });
      toast.success(editing ? "Anúncio atualizado" : "Anúncio cadastrado");
      close();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("anuncios").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["anuncios"] }); toast.success("Anúncio excluído"); close(); },
  });

  const [uploading, setUploading] = useState(false);
  const { data: videoUrls = {} } = useQuery({
    queryKey: ["anuncios-videos", form?.videos.join(",")],
    enabled: !!form?.videos.length,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(VIDEO_BUCKET).createSignedUrls(form?.videos ?? [], 3600);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
    },
  });
  const { data: thumbs = {} } = useQuery({
    queryKey: ["anuncios-thumbs", anuncios.map((a) => a.fotos[0]).join(","), form?.fotos.join(",")],
    enabled: anuncios.length > 0 || !!form?.fotos.length,
    queryFn: async () => {
      const paths = Array.from(new Set([...anuncios.map((a) => a.fotos[0]).filter(Boolean), ...(form?.fotos ?? [])]));
      if (!paths.length) return {};
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths as string[], 3600);
      return Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
    },
  });
  async function upload(files: FileList | null, kind: "fotos" | "videos" = "fotos") {
    if (!files || !form) return;
    setUploading(true);
    const novos: string[] = [];
    try {
      for (const file of Array.from(files)) {
        if (kind === "videos" && (!VIDEO_TYPES.includes(file.type) || file.size > VIDEO_MAX_BYTES)) {
          toast.error(`${file.name}: envie MP4, WebM ou MOV de até 50 MB.`);
          continue;
        }
        const path = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
        const { error } = await supabase.storage.from(kind === "videos" ? VIDEO_BUCKET : BUCKET).upload(path, file);
        if (error) toast.error(`Erro ao enviar ${file.name}: ${error.message}`); else novos.push(path);
      }
    } catch {
      toast.error("Não foi possível concluir o envio. Tente novamente.");
    } finally {
      setForm((f) => (f ? { ...f, [kind]: [...f[kind], ...novos] } : f));
      setUploading(false);
    }
  }
  function close() { setForm(null); setEditing(null); }
  function openEdit(a: Anuncio) {
    setEditing(a);
    setForm({
      titulo: a.titulo, bairro: a.bairro, endereco: a.endereco ?? "", tipo_imovel: a.tipo_imovel, quartos: a.quartos?.toString() ?? "",
      suites: a.suites?.toString() ?? "", banheiros: a.banheiros?.toString() ?? "", vagas: a.vagas?.toString() ?? "",
      area: a.area?.toString() ?? "", valor: a.valor?.toString() ?? "", condominio: a.condominio?.toString() ?? "", iptu: a.iptu?.toString() ?? "", rendimento_mensal: a.rendimento_mensal?.toString() ?? "",
      link: a.link, descricao: a.descricao ?? "", caracteristicas: a.caracteristicas ?? "", contato_whatsapp: a.contato_whatsapp ?? "", fotos: a.fotos ?? [], videos: a.videos ?? [], modalidade: a.modalidade,
      valores_mensais: MESES.map((_, i) => a.valores_mensais?.[i]?.toString() ?? ""), estado: a.estado, cidade: a.cidade, condicao: a.condicao,
    });
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return undefined;
    if (!form.titulo.trim() || !form.bairro.trim()) return toast.error("Informe título e bairro");
    save.mutate(form);
    return undefined;
  }
  async function copiar(a: Anuncio) {
    await navigator.clipboard.writeText(mensagem(a));
    toast.success("Mensagem com link copiada");
  }

  const filtered = useMemo(() => {
    const b = busca.toLowerCase().trim();
    return anuncios.filter((a) => !b || [a.titulo, a.bairro, a.tipo_imovel].some((v) => v.toLowerCase().includes(b)));
  }, [anuncios, busca]);

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-3 border-b bg-card px-6 py-4">
        <Button asChild variant="ghost" size="icon" aria-label="Voltar"><Link to="/crm/leads"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold">Anúncios de imóveis</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} anúncios para enviar aos clientes</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar título, bairro..." className="w-64 pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Button variant="outline" asChild><a href={`${APP_URL}/crm/imoveis`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Página de divulgação</a></Button>
        <Button variant="outline" onClick={async () => { await navigator.clipboard.writeText(`${APP_URL}/crm/imoveis`); toast.success("Link da página de divulgação copiado"); }}><Copy className="h-4 w-4" /> Copiar link de divulgação</Button>
        <Button onClick={() => { setEditing(null); setForm(empty); }}><Plus className="h-4 w-4" /> Novo anúncio</Button>
      </header>

      <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
        {!isLoading && filtered.length === 0 && <p className="text-sm text-muted-foreground">Nenhum anúncio cadastrado ainda.</p>}
        {filtered.map((a) => (
          <article key={a.id} className="flex flex-col rounded-xl border bg-card p-4 shadow-sm">
            <button className="text-left" onClick={() => openEdit(a)}>
              {a.fotos[0] && thumbs[a.fotos[0]] && <img src={thumbs[a.fotos[0]]} alt="" className="mb-3 aspect-video w-full rounded-lg object-cover" />}
              <span className="mr-1 inline-block rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary-foreground">{modalidadeInfo(a.modalidade).label}</span>
              <span className="inline-block rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent-foreground">{a.tipo_imovel}</span>
              <p className="mt-2 font-semibold leading-tight">{a.titulo}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{a.bairro}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                {a.quartos != null && <span className="flex items-center gap-1"><BedDouble className="h-3 w-3" />{a.quartos} qts</span>}
                {a.area != null && <span className="flex items-center gap-1"><Ruler className="h-3 w-3" />{a.area} m²</span>}
              </div>
              <p className="mt-2 font-display text-xl font-semibold text-primary">{resumoPreco(a.modalidade, a.valores_mensais, a.valor)}</p>
              {a.modalidade === "assinatura" && <p className="mt-1 text-xs text-muted-foreground">{ENERGIA_ASSINATURA}</p>}
            </button>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => copiar(a)}><Copy className="h-3.5 w-3.5" /> Copiar</Button>
              <Button size="sm" variant="outline" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(mensagem(a))}`} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
              </Button>
              <Button size="sm" variant="ghost" asChild>
                <a href={`/crm/imovel/${a.id}`} target="_blank" rel="noreferrer" ><Link2 className="h-3.5 w-3.5" /> Página do cliente</a>
              </Button>
            </div>
          </article>
        ))}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? "Editar anúncio" : "Novo anúncio"}</DialogTitle></DialogHeader>
          {form && (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5"><Label>Modalidade</Label>
                <div className="flex flex-wrap gap-2">{MODALIDADES.map((m) => (
                  <Button key={m.value} type="button" size="sm" variant={form.modalidade === m.value ? "default" : "outline"} onClick={() => setForm({ ...form, modalidade: m.value })}>{m.label}</Button>
                ))}</div></div>
              <div className="space-y-1.5"><Label htmlFor="tit">Título</Label>
                <Input id="tit" placeholder="Apartamento vista mar" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="tp">Tipo de imóvel</Label>
                  <Input id="tp" value={form.tipo_imovel} onChange={(e) => setForm({ ...form, tipo_imovel: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="ba">Bairro</Label>
                  <Input id="ba" value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5"><Label htmlFor="uf">Estado (UF)</Label>
                  <Input id="uf" maxLength={2} value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="cid">Cidade</Label>
                  <Input id="cid" value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="cond">Condição</Label>
                  <select id="cond" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.condicao} onChange={(e) => setForm({ ...form, condicao: e.target.value })}>
                    <option value="usado">Usado</option><option value="lancamento">Lançamento</option></select></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="endereco">Endereço (opcional)</Label>
                <Input id="endereco" value={form.endereco} onChange={(e) => setForm({ ...form, endereco: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1.5"><Label htmlFor="quartos">Quartos</Label>
                  <Input id="quartos" inputMode="numeric" value={form.quartos} onChange={(e) => setForm({ ...form, quartos: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="suites">Suítes</Label>
                  <Input id="suites" inputMode="numeric" value={form.suites} onChange={(e) => setForm({ ...form, suites: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="banheiros">Banheiros</Label>
                  <Input id="banheiros" inputMode="numeric" value={form.banheiros} onChange={(e) => setForm({ ...form, banheiros: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="vagas">Vagas</Label>
                  <Input id="vagas" inputMode="numeric" value={form.vagas} onChange={(e) => setForm({ ...form, vagas: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1.5"><Label htmlFor="area">Área (m²)</Label>
                  <Input id="area" inputMode="decimal" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} /></div>
                {form.modalidade !== "assinatura" && <div className="space-y-1.5"><Label htmlFor="valor">{form.modalidade === "venda" ? "Valor (R$)" : "Aluguel mensal (R$)"}</Label>
                  <Input id="valor" inputMode="decimal" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} /></div>}
                <div className="space-y-1.5"><Label htmlFor="condominio">Condomínio (R$)</Label>
                  <Input id="condominio" inputMode="decimal" value={form.condominio} onChange={(e) => setForm({ ...form, condominio: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="iptu">IPTU (R$)</Label>
                  <Input id="iptu" inputMode="decimal" value={form.iptu} onChange={(e) => setForm({ ...form, iptu: e.target.value })} /></div>
              </div>
              {form.modalidade === "assinatura" && <section className="space-y-3">
                <h3 className="font-semibold">Aluguel por assinatura — valores mensais (R$)</h3>
                <p className="text-sm text-muted-foreground">{ENERGIA_ASSINATURA}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{MESES.map((mes, i) => <div key={mes} className="space-y-1.5">
                  <Label htmlFor={`mes-${i}`}>{mes} (R$)</Label>
                  <Input id={`mes-${i}`} inputMode="decimal" placeholder="Sob consulta" value={form.valores_mensais[i]} onChange={(e) => setForm({ ...form, valores_mensais: form.valores_mensais.map((v, k) => k === i ? e.target.value : v) })} />
                </div>)}</div>
              </section>}
              <div className="space-y-1.5"><Label htmlFor="rend">Rendimento mensal estimado — short stay / Airbnb (R$)</Label>
                <Input id="rend" inputMode="decimal" value={form.rendimento_mensal} onChange={(e) => setForm({ ...form, rendimento_mensal: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="zap">WhatsApp de contato (aparece para o cliente)</Label>
                <Input id="zap" placeholder="21 99999-9999" value={form.contato_whatsapp} onChange={(e) => setForm({ ...form, contato_whatsapp: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="ds">Descrição</Label>
                <Textarea id="ds" rows={4} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="car">Características (piscina, varanda, vista mar...)</Label>
                <Textarea id="car" rows={2} value={form.caracteristicas} onChange={(e) => setForm({ ...form, caracteristicas: e.target.value })} /></div>
              <div className="space-y-1.5">
                <Label>Fotos</Label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {form.fotos.map((p, k) => (
                    <div key={p} className="relative">
                      {thumbs[p] ? <img src={thumbs[p]} alt="" className="aspect-square w-full rounded-md object-cover" /> : <div className="aspect-square rounded-md bg-muted" />}
                      {k === 0 && <span className="absolute left-1 top-1 rounded bg-primary px-1 text-[10px] text-primary-foreground">Capa</span>}
                      <Button type="button" size="icon" variant="secondary" aria-label="Remover foto" className="absolute right-1 top-1 h-6 w-6" onClick={() => setForm({ ...form, fotos: form.fotos.filter((x) => x !== p) })}><X className="h-3 w-3" /></Button>
                      <Button type="button" size="sm" variant={k === 0 ? "default" : "secondary"} aria-label={`Usar foto ${k + 1} como capa`} disabled={k === 0} className="absolute bottom-1 left-1 right-1 h-7 px-1 text-[10px]" onClick={() => setForm({ ...form, fotos: escolherCapa(form.fotos, p) })}><Image className="h-3 w-3" />{k === 0 ? "Capa atual" : "Usar como capa"}</Button>
                    </div>
                  ))}
                  <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground hover:bg-muted">
                    <ImagePlus className="h-5 w-5" />{uploading ? "Enviando..." : "Adicionar"}
                    <input type="file" accept="image/*" multiple className="hidden" disabled={uploading} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                  </label>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Vídeos</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {form.videos.map((p, k) => (
                    <div key={p} className="relative">
                      {videoUrls[p] ? <video src={videoUrls[p]} controls preload="metadata" aria-label={`Vídeo ${k + 1} do imóvel`} className="aspect-video w-full rounded-md bg-muted" /> : <div className="aspect-video rounded-md bg-muted" />}
                      <Button type="button" size="icon" variant="secondary" aria-label={`Remover vídeo ${k + 1}`} className="absolute right-1 top-1 h-7 w-7" onClick={() => setForm({ ...form, videos: form.videos.filter((x) => x !== p) })}><X className="h-4 w-4" /></Button>
                    </div>
                  ))}
                </div>
                <Button type="button" variant="outline" disabled={uploading} asChild>
                  <label className="cursor-pointer"><Video className="h-4 w-4" />{uploading ? "Enviando..." : "Adicionar vídeo"}<input type="file" aria-label="Enviar vídeos" accept="video/mp4,video/webm,video/quicktime,.mov" multiple className="hidden" disabled={uploading} onChange={(e) => { upload(e.target.files, "videos"); e.target.value = ""; }} /></label>
                </Button>
              </div>
              <DialogFooter className="gap-2">
                {editing && (
                  <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => confirm("Excluir este anúncio?") && remove.mutate(editing.id)}>
                    <Trash2 className="h-4 w-4" /> Excluir
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={close}>Cancelar</Button>
                <Button type="submit" disabled={save.isPending || uploading}>{save.isPending ? "Salvando..." : "Salvar"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
