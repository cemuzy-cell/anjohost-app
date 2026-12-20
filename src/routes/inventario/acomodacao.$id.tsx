import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { buscarFotosAirbnb } from "@/modules/inventario/lib/airbnb.functions";
import { classificarFotos } from "@/modules/inventario/lib/ia-fotos.functions";
import { COMODOS, comodoLabel } from "@/modules/inventario/lib/comodos";
import { useMaster } from "@/modules/inventario/lib/use-master";
import { ArrowLeft, Check, Copy, ExternalLink, ImagePlus, Link2, Download, Pencil, Trash2, X, FileX, Undo2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/inventario/integrations/supabase/client";
import { SECOES, type Acomodacao, type Campo } from "@/modules/inventario/lib/acomodacoes";
import { AppHeader } from "@/modules/inventario/components/AppHeader";
import { RequireAuth } from "@/modules/inventario/components/RequireAuth";
import { Foto } from "@/modules/inventario/components/Foto";
import { StaysImport, GuestyImport } from "@/modules/inventario/components/StaysImport";
import { BaixarFotos } from "@/modules/inventario/components/BaixarFotos";
import { GuestyComparar } from "@/modules/inventario/components/GuestyComparar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/modules/inventario/components/ui/tabs";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";
import { Textarea } from "@/modules/inventario/components/ui/textarea";

export const Route = createFileRoute("/inventario/acomodacao/$id")({
  head: () => ({
    meta: [
      { title: "Ficha da acomodação — Anjo Host" },
      { name: "description", content: "Fotos, dados, textos, links e acessos da acomodação Anjo Host." },
      { property: "og:title", content: "Ficha da acomodação — Anjo Host" },
      { property: "og:description", content: "Fotos, dados, textos, links e acessos da acomodação Anjo Host." },
    ],
  }),
  component: () => (
    <RequireAuth>
      <Ficha />
    </RequireAuth>
  ),
});

function Ficha() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: a, isLoading } = useQuery({
    queryKey: ["acomodacao", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("acomodacoes").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Acomodacao;
    },
  });

  async function salvar(patch: Partial<Acomodacao>) {
    const { error } = await supabase.from("acomodacoes").update(patch).eq("id", id);
    if (error) {
      toast.error("Erro ao salvar");
      return false;
    }
    qc.setQueryData(["acomodacao", id], { ...a!, ...patch });
    qc.invalidateQueries({ queryKey: ["acomodacoes"] });
    toast.success("Salvo");
    return true;
  }

  async function excluir() {
    if (!confirm("Excluir esta acomodação?")) return;
    await supabase.from("acomodacoes").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["acomodacoes"] });
    navigate({ to: "/inventario" });
  }

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <Link to="/inventario" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Todas as acomodações
        </Link>
        {isLoading || !a ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : (
          <>
            <div className="mb-6 overflow-hidden rounded-2xl bg-ink text-ink-foreground">
              <Foto src={a.fotos[0]} className="aspect-[21/8] w-full" />
              <div className="flex items-start justify-between gap-4 p-5">
                <div>
                  <span className="mb-2 inline-block rounded-md bg-brand px-2 py-0.5 text-xs font-semibold text-brand-foreground">
                    {a.apelido || "—"} · {a.bairro}
                  </span>
                  <h1 className="whitespace-pre-line text-2xl font-semibold leading-tight">{a.nome}</h1>
                  {a.endereco && <p className="mt-1 text-sm text-ink-muted">{a.endereco}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {a.em_distrato ? (
                    <Button
                      size="sm"
                      onClick={async () => {
                        if (await salvar({ em_distrato: false, distrato_em: null })) qc.invalidateQueries({ queryKey: ["distratos"] });
                      }}
                    >
                      <Undo2 className="h-4 w-4" /> Voltar para acomodações
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        if (!confirm("Enviar esta acomodação para Distrato?")) return;
                        if (await salvar({ em_distrato: true, distrato_em: new Date().toISOString() })) {
                          qc.invalidateQueries({ queryKey: ["distratos"] });
                          navigate({ to: "/inventario/distrato" });
                        }
                      }}
                    >
                      <FileX className="h-4 w-4" /> Enviar para distrato
                    </Button>
                  )}
                  <button onClick={excluir} className="text-ink-muted hover:text-destructive" title="Excluir">
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>

            {!a.em_distrato && <GuestyComparar a={a} salvar={salvar} />}

            <Tabs defaultValue="fotos">
              <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
                {[
                  ["fotos", "Fotos"],
                  ["acomodacao", "Acomodação"],
                  ["textos", "Textos"],
                  ["links", "Links"],
                  ["acesso", "Acesso"],
                  ...(a.em_distrato ? [["distrato", "Distrato"]] : []),
                ].map(([v, l]) => (
                  <TabsTrigger
                    key={v}
                    value={v ?? ""}
                    className="rounded-full border px-4 py-1.5 data-[state=active]:border-ink data-[state=active]:bg-ink data-[state=active]:text-ink-foreground"
                  >
                    {l}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="fotos">
                <Fotos a={a} salvar={salvar} />
              </TabsContent>
              {(["acomodacao", "textos", "links", "acesso", "distrato"] as const).map((s) => (
                <TabsContent key={s} value={s}>
                  <Secao a={a} campos={SECOES[s]} salvar={salvar} />
                </TabsContent>
              ))}
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      {ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "Copiado" : "Copiar"}
    </button>
  );
}

function Secao({ a, campos, salvar }: { a: Acomodacao; campos: Campo[]; salvar: (p: Partial<Acomodacao>) => Promise<boolean> }) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  function abrir() {
    setForm(Object.fromEntries(campos.map((c) => [c.key, (a[c.key] as string | null) ?? ""])));
    setEdit(true);
  }
  async function ok() {
    const patch = Object.fromEntries(campos.map((c) => [c.key, form[c.key]?.trim() ? form[c.key] : null]));
    if (patch["nome"] === null) patch["nome"] = "";
    if (patch["apelido"] === null) patch["apelido"] = "";
    if (patch["bairro"] === null) patch["bairro"] = a.bairro;
    if (await salvar(patch as Partial<Acomodacao>)) setEdit(false);
  }

  return (
    <div className="rounded-2xl border bg-card">
      <div className="flex justify-end gap-2 border-b p-3">
        {edit ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => setEdit(false)}>
              <X className="h-4 w-4" /> Cancelar
            </Button>
            <Button size="sm" onClick={ok}>
              <Check className="h-4 w-4" /> Salvar
            </Button>
          </>
        ) : (
          <Button variant="outline" size="sm" onClick={abrir}>
            <Pencil className="h-4 w-4" /> Editar
          </Button>
        )}
      </div>
      <dl className="divide-y">
        {campos.map((c) => {
          const v = (a[c.key] as string | null) ?? "";
          return (
            <div key={c.key} className="grid gap-1 p-4 sm:grid-cols-[200px_1fr] sm:gap-4">
              <dt className="text-sm font-medium text-muted-foreground">{c.label}</dt>
              <dd className="min-w-0">
                {edit ? (
                  c.long ? (
                    <Textarea
                      rows={c.key.startsWith("texto") || c.key === "distrato" ? 10 : 3}
                      value={form[c.key]}
                      onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    />
                  ) : (
                    <Input value={form[c.key]} onChange={(e) => setForm({ ...form, [c.key]: e.target.value })} />
                  )
                ) : !v ? (
                  <span className="text-sm text-muted-foreground/60">—</span>
                ) : c.link && /^https?:\/\//.test(v) ? (
                  <a href={v} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-foreground underline decoration-brand underline-offset-4">
                    Abrir {c.label} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p className="whitespace-pre-line break-words text-sm">
                      {c.key === "proprietario_telefone" ? (
                        <a href={`https://wa.me/${v.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="underline decoration-brand underline-offset-4">
                          {v}
                        </a>
                      ) : (
                        v
                      )}
                    </p>
                    {c.copy && <CopyBtn text={v} />}
                  </div>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function Fotos({ a, salvar }: { a: Acomodacao; salvar: (p: Partial<Acomodacao>) => Promise<boolean> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const buscar = useServerFn(buscarFotosAirbnb);
  const classificar = useServerFn(classificarFotos);
  const master = useMaster();
  const iaRef = useRef<HTMLInputElement>(null);
  const [iaMsg, setIaMsg] = useState<string | null>(null);
  const comodos = (a.fotos_comodos ?? {}) as Record<string, string>;

  async function doAirbnb() {
    if (!a.link_airbnb) return;
    setBusy(true);
    try {
      const r = await buscar({ data: { url: a.link_airbnb } });
      const novas = r.fotos.filter((f: string) => !a.fotos.includes(f));
      if (!novas.length) toast.error(r.erro ?? "Nenhuma foto encontrada no anúncio");
      else await salvar({ fotos: [...a.fotos, ...novas] });
    } catch {
      toast.error("Não foi possível buscar no Airbnb");
    }
    setBusy(false);
  }

  async function organizar(refs: string[], fotosBase = a.fotos) {
    setBusy(true);
    setIaMsg(`Analisando ${refs.length} foto(s)…`);
    try {
      const r = await classificar({ data: { refs } });
      await salvar({ fotos: fotosBase, fotos_comodos: { ...comodos, ...r } });
      setIaMsg(`${Object.keys(r).length} foto(s) organizadas por cômodo.`);
    } catch (e) {
      setIaMsg(null);
      toast.error((e as Error).message || "Falha ao organizar com IA");
    }
    setBusy(false);
  }

  async function upload(files: FileList | null, comIa = false) {
    if (!files?.length) return;
    setBusy(true);
    const novos: string[] = [];
    for (const f of Array.from(files)) {
      const path = `${a.id}/${Date.now()}-${f.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("fotos").upload(path, f);
      if (error) toast.error(`Falha: ${f.name}`);
      else novos.push(path);
    }
    setBusy(false);
    if (!novos.length) return;
    if (comIa) {
      if (await salvar({ fotos: [...a.fotos, ...novos] })) await organizar(novos, [...a.fotos, ...novos]);
    } else await salvar({ fotos: [...a.fotos, ...novos] });
  }

  async function remover(ref: string) {
    if (!confirm("Remover esta foto?")) return;
    if (!/^https?:\/\//.test(ref)) await supabase.storage.from("fotos").remove([ref]);
    const { [ref]: _, ...resto } = comodos;
    await salvar({ fotos: a.fotos.filter((f) => f !== ref), fotos_comodos: resto });
  }

  async function capa(ref: string) {
    await salvar({ fotos: [ref, ...a.fotos.filter((f) => f !== ref)] });
  }

  async function mudarComodo(ref: string, v: string) {
    const novo = { ...comodos };
    if (v) novo[ref] = v;
    else delete novo[ref];
    await salvar({ fotos_comodos: novo });
  }

  const ordem = COMODOS.map((c) => c[0] as string);
  const grupos: [string, string[]][] = [];
  for (const f of a.fotos) {
    const k = comodos[f] ?? "";
    const g = grupos.find((x) => x[0] === k);
    if (g) g[1].push(f);
    else grupos.push([k, [f]]);
  }
  grupos.sort((x, y) => (x[0] ? ordem.indexOf(x[0]) : 99) - (y[0] ? ordem.indexOf(y[0]) : 99));
  const semComodo = a.fotos.filter((f) => !comodos[f]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-2xl border bg-card p-4 sm:flex-row sm:flex-wrap">
        <Button onClick={() => inputRef.current?.click()} disabled={busy}>
          <ImagePlus className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar fotos"}
        </Button>
        {a.link_airbnb && (
          <Button variant="outline" onClick={doAirbnb} disabled={busy}>
            <Download className="h-4 w-4" /> Buscar do Airbnb
          </Button>
        )}
        <BaixarFotos fotos={a.fotos} comodos={comodos} nome={a.apelido || a.nome} />
        {[StaysImport, GuestyImport].map((Imp, i) => (
          <Imp
            key={i}
            apelido={a.apelido}
            disabled={busy}
            onFotos={async (fs) => {
              const novas = fs.filter((f) => !a.fotos.includes(f));
              if (!novas.length) toast.info("Essas fotos já estão aqui");
              else await salvar({ fotos: [...a.fotos, ...novas] });
            }}
          />
        ))}
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files)} />
        <form
          className="flex flex-1 gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!/^https?:\/\//.test(link)) { toast.error("Cole um link começando com http"); return; }
            if (await salvar({ fotos: [...a.fotos, link] })) setLink("");
          }}
        >
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="…ou cole o link de uma imagem" />
          <Button type="submit" variant="outline">
            <Link2 className="h-4 w-4" />
          </Button>
        </form>
      </div>
      {master && (
        <div className="flex flex-col gap-2 rounded-2xl border border-brand/40 bg-brand/5 p-4 sm:flex-row sm:items-center">
          <Sparkles className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
          <p className="flex-1 text-sm">
            {iaMsg ?? "Envie fotos e a IA identifica cada cômodo e organiza a galeria."}
          </p>
          <Button onClick={() => iaRef.current?.click()} disabled={busy}>
            <Sparkles className="h-4 w-4" /> Enviar e organizar com IA
          </Button>
          {semComodo.length > 0 && (
            <Button variant="outline" onClick={() => organizar(semComodo)} disabled={busy}>
              Organizar {semComodo.length} sem cômodo
            </Button>
          )}
          <input ref={iaRef} type="file" accept="image/*" multiple hidden onChange={(e) => upload(e.target.files, true)} />
        </div>
      )}
      {a.fotos.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma foto ainda.</p>
      ) : (
        grupos.map(([k, lista]) => (
          <section key={k}>
            <h3 className="mb-2 text-sm font-semibold">
              {k ? comodoLabel(k) : "Sem cômodo"} <span className="font-normal text-muted-foreground">· {lista.length}</span>
            </h3>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {lista.map((f) => (
                <div key={f} className="group relative overflow-hidden rounded-xl border">
                  <Foto src={f} className="aspect-[4/3] w-full" />
                  {a.fotos[0] === f && (
                    <span className="absolute left-2 top-2 rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-brand-foreground">CAPA</span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-ink/70 p-1.5 opacity-0 transition group-hover:opacity-100">
                    <select
                      value={comodos[f] ?? ""}
                      onChange={(e) => mudarComodo(f, e.target.value)}
                      className="mr-auto rounded bg-ink px-1 py-0.5 text-xs text-ink-foreground"
                      aria-label="Cômodo"
                    >
                      <option value="">Sem cômodo</option>
                      {COMODOS.map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                    {a.fotos[0] !== f && (
                      <button onClick={() => capa(f)} className="rounded px-2 py-1 text-xs text-ink-foreground hover:text-brand">
                        Tornar capa
                      </button>
                    )}
                    <button onClick={() => remover(f)} className="rounded p-1 text-ink-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
