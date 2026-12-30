import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, FileText, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Switch } from "@/modules/limpezas/components/ui/switch";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { uploadFile, useMe, useSignedUrl } from "@/modules/limpezas/lib/app";
import { useAttempts } from "@/modules/limpezas/lib/training";

export const Route = createFileRoute("/limpezas/_authenticated/cursos/$id")({
  head: () => ({
    meta: [
      { title: "Curso — Anjo Host" },
      { name: "description", content: "Material de treinamento e prova do curso da Anjo Host." },
      { property: "og:title", content: "Curso — Anjo Host" },
      { property: "og:description", content: "Material de treinamento e prova do curso da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CoursePage,
});

const KIND_LABEL: Record<string, string> = { video: "Vídeo", pdf: "PDF", imagem: "Imagem", texto: "Texto", link: "Link" };

function useCourse(id: string) {
  return useQuery({
    queryKey: ["course", id],
    queryFn: async () => {
      const [{ data: course }, { data: materials }, { data: questions }] = await Promise.all([
        supabase.from("courses").select("*").eq("id", id).maybeSingle(),
        supabase.from("course_materials").select("*").eq("course_id", id).order("position").order("created_at"),
        supabase.from("course_questions").select("*").eq("course_id", id).order("position").order("created_at"),
      ]);
      return { course, materials: materials ?? [], questions: (questions ?? []).map((q) => ({ ...q, options: (q.options as string[] | null) ?? [] })) };
    },
  });
}

function CoursePage() {
  const { id } = Route.useParams();
  const { data: me } = useMe();
  const { data, isLoading } = useCourse(id);
  if (isLoading || !me) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!data?.course) return <p className="text-sm text-muted-foreground">Curso não encontrado.</p>;
  const editing = me.isMaster && !me.preview;
  return (
    <>
      <Link to="/limpezas/cursos" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Cursos</Link>
      {editing ? <CourseEditor id={id} data={data} /> : <CourseView data={data} uid={me.user.id} canSubmit={(me.role === "cleaner" || me.isCleaningSupervisor) && !me.preview} />}
    </>
  );
}

type CourseData = NonNullable<ReturnType<typeof useCourse>["data"]>;
type Material = CourseData["materials"][number];

function MaterialView({ m }: { m: Material }) {
  const { data: url } = useSignedUrl(m.path);
  return (
    <div className="panel p-5">
      <div className="mb-2 flex items-center gap-2">
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">{KIND_LABEL[m.kind] ?? m.kind}</span>
        <h3 className="font-display text-lg font-bold">{m.title}</h3>
      </div>
      {m.body && <p className="whitespace-pre-wrap text-sm">{m.body}</p>}
      {m.kind === "video" && url && <video src={url} controls className="mt-2 w-full rounded-xl bg-foreground/5" />}
      {m.kind === "imagem" && url && <img src={url} alt={m.title} className="mt-2 max-h-[520px] w-full rounded-xl object-contain" />}
      {m.kind === "pdf" && url && (
        <Button asChild variant="outline" className="mt-2 rounded-full"><a href={url} target="_blank" rel="noopener noreferrer"><FileText className="size-4" /> Abrir PDF</a></Button>
      )}
      {m.kind === "link" && m.url && (
        <Button asChild variant="outline" className="mt-2 rounded-full"><a href={m.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Abrir</a></Button>
      )}
    </div>
  );
}

/* ---------------- Cleaner: study + quiz ---------------- */

function CourseView({ data, uid, canSubmit }: { data: CourseData; uid: string; canSubmit: boolean }) {
  const qc = useQueryClient();
  const c = data.course!;
  const { data: attempts = [] } = useAttempts(uid);
  const mine = attempts.filter((a) => a.course_id === c.id);
  const passed = mine.some((a) => a.passed);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ score: number; passed: boolean; total: number; correct: number; pass_score: number; cleared: boolean } | null>(null);
  const submit = useMutation({
    mutationFn: async () => {
      const { data: r, error } = await supabase.rpc("submit_course_quiz", { _course: c.id, _answers: answers });
      if (error) throw error;
      return r as NonNullable<typeof result>;
    },
    onSuccess: (r) => {
      setResult(r);
      qc.invalidateQueries({ queryKey: ["course-attempts"] });
      qc.invalidateQueries({ queryKey: ["clearance"] });
      if (r.cleared) toast.success("Parabéns! Você está liberada para receber limpezas.");
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const total = data.questions.length;
  const answered = data.questions.filter((q) => answers[q.id] !== undefined).length;

  return (
    <>
      <PageHeader eyebrow="Curso" title={c.title}>
        {passed && <span className="rounded-full bg-success-soft px-3 py-1 text-sm font-semibold text-success">Aprovada</span>}
      </PageHeader>
      {c.description && <p className="mb-6 max-w-3xl whitespace-pre-wrap text-muted-foreground">{c.description}</p>}
      <div className="space-y-4">
        {data.materials.length === 0 ? <p className="panel p-6 text-sm text-muted-foreground">Sem material neste curso.</p> : data.materials.map((m) => <MaterialView key={m.id} m={m} />)}
      </div>

      <section className="panel mt-8 p-5">
        <div className="eyebrow">Prova</div>
        <p className="text-sm text-muted-foreground">
          {total ? `${total} perguntas. Para passar, acerte pelo menos ${c.pass_score}%. Pode tentar quantas vezes precisar.` : "Este curso não tem perguntas. Depois de ver o material, confirme abaixo."}
        </p>
        {result ? (
          <div className={`mt-4 rounded-2xl p-5 ${result.passed ? "bg-success-soft" : "bg-warning-soft"}`}>
            <div className="flex items-center gap-2 font-display text-xl font-bold">
              {result.passed ? <CheckCircle2 className="size-6 text-success" /> : <XCircle className="size-6 text-warning" />}
              {result.passed ? "Você passou!" : "Ainda não foi dessa vez"}
            </div>
            <p className="mt-1 text-sm">{total ? `Você acertou ${result.correct} de ${result.total} (${result.score}%). Precisava de ${result.pass_score}%.` : "Curso concluído."}</p>
            {!result.passed && <Button className="mt-3 rounded-full" onClick={() => { setResult(null); setAnswers({}); }}>Tentar de novo</Button>}
            {result.passed && <Button asChild className="mt-3 rounded-full"><Link to="/limpezas/cursos">Voltar aos cursos</Link></Button>}
          </div>
        ) : (
          <form className="mt-4 space-y-5" onSubmit={(e) => { e.preventDefault(); if (answered < total) { toast.error("Responda todas as perguntas."); return; } submit.mutate(); }}>
            {data.questions.map((q, i) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="font-semibold">{i + 1}. {q.question}</legend>
                {q.options.map((o, j) => (
                  <label key={j} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${answers[q.id] === j ? "border-primary bg-blush" : "bg-card"}`}>
                    <input type="radio" name={q.id} checked={answers[q.id] === j} onChange={() => setAnswers({ ...answers, [q.id]: j })} className="accent-primary" />
                    {o}
                  </label>
                ))}
              </fieldset>
            ))}
            {canSubmit ? (
              <Button type="submit" size="lg" className="rounded-full" disabled={submit.isPending}>{total ? "Enviar respostas" : "Concluí o curso"}</Button>
            ) : (
              <p className="text-sm text-muted-foreground">Só a diarista envia a prova. Aqui você vê como ela aparece.</p>
            )}
          </form>
        )}
      </section>
    </>
  );
}

/* ---------------- Master: editor ---------------- */

function CourseEditor({ id, data }: { id: string; data: CourseData }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const c = data.course!;
  const [f, setF] = useState({ title: c.title, description: c.description ?? "", pass_score: String(c.pass_score), published: c.published });
  const refresh = () => qc.invalidateQueries({ queryKey: ["course", id] });
  const save = useMutation({
    mutationFn: async (patch?: Partial<typeof f>) => {
      const v = { ...f, ...patch };
      const ps = Math.min(100, Math.max(0, Number(v.pass_score) || 0));
      if (v.title.trim().length < 2) throw new Error("Dê um nome ao curso.");
      const { error } = await supabase.from("courses").update({ title: v.title.trim(), description: v.description.trim() || null, pass_score: ps, published: v.published }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Curso salvo."); refresh(); qc.invalidateQueries({ queryKey: ["courses"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["courses"] }); navigate({ to: "/limpezas/cursos" }); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <>
      <PageHeader eyebrow="Editar curso" title={c.title}>
        <label className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm font-medium">
          <SwitchSalvar valor={f.published} onSalvar={async (v) => { await save.mutateAsync({ published: v }); setF({ ...f, published: v }); }} />
          {f.published ? "Publicado" : "Rascunho"}
        </label>
        <Button variant="outline" className="rounded-full" onClick={() => { if (window.confirm("Apagar este curso, o material e as provas?")) del.mutate(); }}><Trash2 className="size-4" /> Apagar</Button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel space-y-3 p-5 lg:col-span-5">
          <div className="eyebrow">Sobre o curso</div>
          <div className="space-y-1.5"><Label>Nome</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Descrição</Label><Textarea rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Nota mínima para passar (%)</Label><Input type="number" min={0} max={100} value={f.pass_score} onChange={(e) => setF({ ...f, pass_score: e.target.value })} className="w-32" /></div>
          <Button className="rounded-full" onClick={() => save.mutate(undefined)} disabled={save.isPending}>Salvar</Button>
          <p className="text-xs text-muted-foreground">Só cursos publicados aparecem para as diaristas e contam para a liberação.</p>
        </section>

        <section className="space-y-4 lg:col-span-7">
          <div className="eyebrow">Material</div>
          {data.materials.map((m) => (
            <div key={m.id} className="relative">
              <MaterialView m={m} />
              <button
                className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-card text-muted-foreground hover:text-primary"
                aria-label="Apagar material"
                onClick={async () => {
                  if (!window.confirm("Apagar este material?")) return;
                  const { error } = await supabase.from("course_materials").delete().eq("id", m.id);
                  if (error) toast.error(error.message); else refresh();
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
          <AddMaterial courseId={id} position={data.materials.length} onDone={refresh} />
        </section>

        <section className="space-y-4 lg:col-span-12">
          <div className="eyebrow">Prova</div>
          <Questions courseId={id} questions={data.questions} onDone={refresh} />
        </section>
      </div>
    </>
  );
}

function AddMaterial({ courseId, position, onDone }: { courseId: string; position: number; onDone: () => void }) {
  const [kind, setKind] = useState("video");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const needsFile = kind === "video" || kind === "pdf" || kind === "imagem";
  const accept = kind === "video" ? "video/*" : kind === "pdf" ? "application/pdf" : "image/*";

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) { toast.error("Dê um título ao material."); return; }
    if (needsFile && !file) { toast.error("Escolha o arquivo."); return; }
    if (kind === "link" && !/^https?:\/\//.test(url.trim())) { toast.error("Cole um link começando com https://"); return; }
    if (kind === "texto" && !body.trim()) { toast.error("Escreva o texto."); return; }
    setBusy(true);
    try {
      const path = needsFile && file ? await uploadFile(file, `cursos/${courseId}`) : null;
      const { error } = await supabase.from("course_materials").insert({ course_id: courseId, kind, title: title.trim(), body: body.trim() || null, url: kind === "link" ? url.trim() : null, path, position });
      if (error) throw error;
      setTitle(""); setBody(""); setUrl(""); setFile(null);
      toast.success("Material adicionado.");
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className="panel space-y-3 border-dashed p-5">
      <div className="font-semibold">Adicionar material</div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(KIND_LABEL).map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setKind(k); setFile(null); }} className={`rounded-full border px-3 py-1 text-sm font-medium ${kind === k ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>{l}</button>
        ))}
      </div>
      <div className="space-y-1.5"><Label>Título</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      {needsFile && <div className="space-y-1.5"><Label>Arquivo</Label><Input key={kind} type="file" accept={accept} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>}
      {kind === "link" && <div className="space-y-1.5"><Label>Link (YouTube, Google Drive…)</Label><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" /></div>}
      <div className="space-y-1.5"><Label>{kind === "texto" ? "Texto" : "Explicação (opcional)"}</Label><Textarea rows={kind === "texto" ? 6 : 2} value={body} onChange={(e) => setBody(e.target.value)} /></div>
      <Button type="submit" className="rounded-full" disabled={busy}>{busy ? "Enviando…" : "Adicionar"}</Button>
    </form>
  );
}

function Questions({ courseId, questions, onDone }: { courseId: string; questions: CourseData["questions"]; onDone: () => void }) {
  const { data: keys = [] } = useQuery({
    queryKey: ["course-keys", courseId, questions.length],
    queryFn: async () => {
      if (!questions.length) return [];
      const { data } = await supabase.from("course_question_keys").select("*").in("question_id", questions.map((q) => q.id));
      return data ?? [];
    },
  });
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState(["", "", "", ""]);
  const [right, setRight] = useState(0);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const filled = opts.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
    if (q.trim().length < 3) { toast.error("Escreva a pergunta."); return; }
    if (filled.length < 2) { toast.error("Coloque pelo menos duas respostas."); return; }
    const correct = filled.findIndex((x) => x.i === right);
    if (correct < 0) { toast.error("Marque a resposta certa."); return; }
    setBusy(true);
    try {
      const { data: row, error } = await supabase.from("course_questions").insert({ course_id: courseId, question: q.trim(), options: filled.map((x) => x.o), position: questions.length }).select("id").single();
      if (error) throw error;
      const { error: kErr } = await supabase.from("course_question_keys").insert({ question_id: row.id, correct_index: correct });
      if (kErr) throw kErr;
      setQ(""); setOpts(["", "", "", ""]); setRight(0);
      toast.success("Pergunta adicionada.");
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-3">
        {questions.length === 0 && <p className="panel p-5 text-sm text-muted-foreground">Nenhuma pergunta. Sem perguntas, a diarista só confirma que viu o material.</p>}
        {questions.map((item, i) => {
          const k = keys.find((x) => x.question_id === item.id)?.correct_index;
          return (
            <div key={item.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold">{i + 1}. {item.question}</div>
                <button
                  className="text-muted-foreground hover:text-primary"
                  aria-label="Apagar pergunta"
                  onClick={async () => {
                    if (!window.confirm("Apagar esta pergunta?")) return;
                    const { error } = await supabase.from("course_questions").delete().eq("id", item.id);
                    if (error) toast.error(error.message); else onDone();
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {item.options.map((o, j) => (
                  <li key={j} className={`flex items-center gap-2 ${j === k ? "font-semibold text-success" : "text-muted-foreground"}`}>
                    {j === k ? <CheckCircle2 className="size-4" /> : <span className="inline-block size-4" />} {o}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <form onSubmit={add} className="panel space-y-3 border-dashed p-5">
        <div className="font-semibold">Nova pergunta</div>
        <div className="space-y-1.5"><Label>Pergunta</Label><Textarea rows={2} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Label>Respostas (marque a certa)</Label>
        {opts.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="radio" name="right" checked={right === i} onChange={() => setRight(i)} className="accent-primary" aria-label={`Resposta ${i + 1} é a certa`} />
            <Input value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Resposta ${i + 1}${i > 1 ? " (opcional)" : ""}`} />
          </div>
        ))}
        <Button type="submit" className="rounded-full" disabled={busy}>Adicionar pergunta</Button>
      </form>
    </div>
  );
}
