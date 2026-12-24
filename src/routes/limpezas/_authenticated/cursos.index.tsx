import { locale } from "@/lib/i18n";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Download, ExternalLink, FileSignature, GraduationCap, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { useMe, useTeam } from "@/modules/limpezas/lib/app";
import {
  PLACEHOLDERS,
  TAX_LABEL,
  cadastrosUrl,
  contractMissing,
  digits,
  downloadContractPdf,
  fillContract,
  useAttempts,
  useClearance,
  useCourseExemption,
  coursesRequired,
  usePublishedCourses,
  type ContractData,
} from "@/modules/limpezas/lib/training";
import { submitCompanySignedContract, submitSignedContract } from "@/modules/limpezas/lib/training.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/limpezas/components/ui/dialog";

export const Route = createFileRoute("/limpezas/_authenticated/cursos/")({
  head: () => ({
    meta: [
      { title: "Cursos e contrato — Anjo Host" },
      { name: "description", content: "Cursos de treinamento e contrato das diaristas de limpeza da Anjo Host." },
      { property: "og:title", content: "Cursos e contrato — Anjo Host" },
      { property: "og:description", content: "Cursos de treinamento e contrato das diaristas de limpeza da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CursosPage,
});

const GOVBR_URL = "https://assinador.iti.br/";

function CursosPage() {
  const { data: me } = useMe();
  const [tab, setTab] = useState<"cursos" | "contrato" | "diaristas">("cursos");
  if (!me) return null;
  if (me.role === "cleaner" || me.isCleaningSupervisor) return <CleanerTraining uid={me.user.id} preview={me.preview} />;
  if (me.role !== "supervisor") return <p className="text-sm text-muted-foreground">Esta página é da equipe de limpeza.</p>;
  const tabs: { k: "cursos" | "contrato" | "diaristas"; l: string }[] = [
    { k: "cursos", l: "Cursos" },
    ...(me.isMaster ? [{ k: "contrato" as const, l: "Contrato" }] : []),
    { k: "diaristas", l: "Diaristas" },
  ];
  return (
    <>
      <PageHeader eyebrow="Treinamento" title="Cursos e contrato">
        <div className="flex items-center rounded-full border bg-card p-1 text-sm">
          {tabs.map((t) => (
            <button key={t.k} onClick={() => setTab(t.k)} className={`rounded-full px-3 py-1 font-medium ${tab === t.k ? "bg-primary text-primary-foreground" : ""}`}>{t.l}</button>
          ))}
        </div>
      </PageHeader>
      {tab === "cursos" && <CoursesAdmin isMaster={me.isMaster} />}
      {tab === "contrato" && me.isMaster && <ContractTemplateEditor />}
      {tab === "diaristas" && <CleanersProgress isMaster={me.isMaster} />}
    </>
  );
}

/* ---------------- Cleaner ---------------- */

function CleanerTraining({ uid, preview }: { uid: string; preview: boolean }) {
  const { data: clearance } = useClearance(uid);
  const { data: exempt = false } = useCourseExemption(uid);
  const { data: courses = [] } = usePublishedCourses();
  const { data: attempts = [] } = useAttempts(uid);
  const { data: contract, isSuccess: contractLoaded } = useQuery({
    queryKey: ["my-contract", uid],
    queryFn: async () => (await supabase.from("cleaner_contracts").select("*").eq("user_id", uid).maybeSingle()).data,
  });
  const published = courses.filter((c) => c.published);
  const passed = published.filter((c) => attempts.some((a) => a.course_id === c.id && a.passed));
  const coursesDone = !coursesRequired(exempt) || passed.length === published.length;

  return (
    <>
      <PageHeader eyebrow="Treinamento" title="Cursos e contrato" />
      {clearance ? (
        <div className="panel mb-6 flex items-center gap-3 bg-success-soft p-5">
          <CheckCircle2 className="size-8 shrink-0 text-success" />
          <div>
            <div className="font-display text-lg font-bold">Você está liberada para receber limpezas</div>
            <p className="text-sm text-muted-foreground">Você pode rever os cursos quando quiser.</p>
          </div>
        </div>
      ) : (
        <div className="panel mb-6 p-5">
          <div className="font-display text-lg font-bold text-wine">{exempt ? "Para receber limpezas, assine seu contrato" : "Para receber limpezas, faça as duas etapas"}</div>
          <ul className="mt-3 space-y-2 text-sm">
            {!exempt && <Step done={coursesDone}>Passar na prova de todos os cursos ({passed.length} de {published.length})</Step>}
            <Step done={!!contract?.signed_at}>Assinar o contrato pelo gov.br e enviar aqui</Step>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">{exempt ? "Cursos dispensados pelo cadastro direto. A assinatura do contrato continua obrigatória." : "Quando as duas estiverem feitas, seu acesso é liberado na hora."}</p>
        </div>
      )}

      <section className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><GraduationCap className="size-5" /> 1. Cursos</h2>
        {published.length === 0 ? (
          <p className="panel p-6 text-sm text-muted-foreground">Nenhum curso disponível ainda.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {published.map((c) => {
              const mine = attempts.filter((a) => a.course_id === c.id);
              const best = mine.reduce((m, a) => Math.max(m, a.score), -1);
              const ok = mine.some((a) => a.passed);
              return (
                <Link key={c.id} to="/limpezas/cursos/$id" params={{ id: c.id }} className="panel block p-5 hover:shadow-soft">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-bold">{c.title}</h3>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ok ? "bg-success-soft text-success" : mine.length ? "bg-warning-soft text-warning" : "bg-secondary"}`}>
                      {ok ? `Aprovada · ${best}%` : mine.length ? `Tente de novo · ${best}%` : "A fazer"}
                    </span>
                  </div>
                  {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">Nota mínima: {c.pass_score}%</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><FileSignature className="size-5" /> 2. Contrato</h2>
        <ContractSection uid={uid} preview={preview} contract={contractLoaded ? (contract ?? null) : undefined} />
      </section>
    </>
  );
}

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      {done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5 text-muted-foreground" />}
      <span className={done ? "line-through opacity-70" : ""}>{children}</span>
    </li>
  );
}

type ContractRow = { user_id: string; full_name: string | null; cpf: string | null; tax_type: string; mei_cnpj: string | null; address: string | null; phone: string | null; email: string | null; signed_path: string | null; signed_at: string | null; govbr_detected: boolean | null; company_signed_path: string | null; company_signed_at: string | null };

function ContractSection({ uid, preview, contract }: { uid: string; preview: boolean; contract: ContractRow | null | undefined }) {
  const qc = useQueryClient();
  const submit = useServerFn(submitSignedContract);
  const { data: me } = useMe();
  const { data: template } = useQuery({
    queryKey: ["contract-template"],
    queryFn: async () => (await supabase.from("contract_template").select("body").eq("id", 1).maybeSingle()).data?.body ?? "",
  });
  const { data: app } = useQuery({
    queryKey: ["application-of", uid],
    queryFn: async () => (await supabase.from("professional_applications").select("full_name, document_number, tax_type, mei_cnpj, address, phone, email").eq("user_id", uid).maybeSingle()).data,
  });
  const [f, setF] = useState<ContractData | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (f || contract === undefined || app === undefined) return;
    setF(
      contract
        ? { full_name: contract.full_name ?? "", cpf: contract.cpf ?? "", tax_type: contract.tax_type === "mei" ? "mei" : "cpf", mei_cnpj: contract.mei_cnpj ?? "", address: contract.address ?? "", phone: contract.phone ?? "", email: contract.email ?? "" }
        : {
            full_name: app?.full_name ?? me?.profile?.full_name ?? "",
            cpf: app && digits(app.document_number).length === 11 ? app.document_number : "",
            tax_type: app?.tax_type === "mei" ? "mei" : "cpf",
            mei_cnpj: app?.mei_cnpj ?? "",
            address: app?.address ?? "",
            phone: app?.phone ?? me?.profile?.phone ?? "",
            email: app?.email ?? (preview ? "" : me?.user.email ?? ""),
          },
    );
  }, [contract, app, me, f, preview]);

  if (!f) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  if (contract?.signed_at) {
    const both = !!contract.company_signed_at;
    return (
      <div className="panel flex flex-wrap items-center gap-3 p-5">
        <CheckCircle2 className="size-6 text-success" />
        <div className="flex-1">
          <div className="font-semibold">Você assinou em {new Date(contract.signed_at).toLocaleDateString(locale())}</div>
          <p className="text-sm text-muted-foreground">
            {both ? `A Anjo Host também assinou em ${new Date(contract.company_signed_at!).toLocaleDateString(locale())}. O contrato está completo.` : "Falta a assinatura da Anjo Host. Você não precisa fazer nada."}
          </p>
        </div>
        <Button variant="outline" className="rounded-full" onClick={async () => { const u = await cadastrosUrl(contract.company_signed_path ?? contract.signed_path); if (u) window.open(u, "_blank", "noopener"); }}>Ver meu contrato</Button>
      </div>
    );
  }

  const missing = contractMissing(f);
  const saved = !!contract && (["full_name", "cpf", "tax_type", "mei_cnpj", "address", "phone", "email"] as const).every((k) => (contract[k] ?? "") === f[k]);
  const set = (k: keyof ContractData) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (preview) { toast.info("Modo visualização: nada é salvo."); return; }
    if (missing.length) { toast.error(`Falta: ${missing.join(", ")}.`); return; }
    const row = { ...f!, cpf: digits(f!.cpf), mei_cnpj: f!.tax_type === "mei" ? digits(f!.mei_cnpj) : "" };
    const { error } = contract
      ? await supabase.from("cleaner_contracts").update(row).eq("user_id", uid)
      : await supabase.from("cleaner_contracts").insert({ user_id: uid, ...row });
    if (error) { toast.error(error.message); return; }
    setF({ ...f!, ...row });
    toast.success("Dados salvos.");
    await qc.invalidateQueries({ queryKey: ["my-contract", uid] });
  }

  async function upload(file: File) {
    if (preview) { toast.info("Modo visualização: nada é salvo."); return; }
    if (file.type && file.type !== "application/pdf") { toast.error("Envie o arquivo em PDF."); return; }
    setBusy(true);
    try {
      const path = `${uid}/contrato-assinado-${crypto.randomUUID()}.pdf`;
      const { error } = await supabase.storage.from("cadastros").upload(path, file, { contentType: "application/pdf" });
      if (error) throw error;
      const r = await submit({ data: { path } });
      toast.success(r.cleared ? "Contrato recebido! Você já está liberada para receber limpezas." : "Contrato recebido! Agora termine os cursos para ser liberada.");
      qc.invalidateQueries({ queryKey: ["my-contract", uid] });
      qc.invalidateQueries({ queryKey: ["clearance", uid] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="panel space-y-4 p-5">
        <div className="font-semibold">Seus dados para o contrato</div>
        <div className="space-y-1.5">
          <Label>Como você trabalha?</Label>
          <div className="flex flex-wrap gap-2">
            {(["cpf", "mei"] as const).map((t) => (
              <button key={t} type="button" onClick={() => setF({ ...f, tax_type: t })} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${f.tax_type === t ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>{TAX_LABEL[t]}</button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5"><Label>Nome completo</Label><Input value={f.full_name} onChange={set("full_name")} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>CPF</Label><Input inputMode="numeric" value={f.cpf} onChange={set("cpf")} placeholder="000.000.000-00" /></div>
          {f.tax_type === "mei" && <div className="space-y-1.5"><Label>CNPJ do MEI</Label><Input inputMode="numeric" value={f.mei_cnpj} onChange={set("mei_cnpj")} placeholder="00.000.000/0000-00" /></div>}
        </div>
        <div className="space-y-1.5"><Label>Endereço completo</Label><Input value={f.address} onChange={set("address")} placeholder="Rua, número, bairro, cidade" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Telefone</Label><Input value={f.phone} onChange={set("phone")} /></div>
          <div className="space-y-1.5"><Label>E-mail</Label><Input type="email" value={f.email} onChange={set("email")} /></div>
        </div>
        <Button className="rounded-full" variant={saved ? "outline" : "default"} onClick={save}>{saved ? "Dados salvos" : "Salvar dados"}</Button>
      </div>

      <div className="panel space-y-4 p-5">
        <div className="font-semibold">Assinar pelo gov.br</div>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Baixe seu contrato, já preenchido com os seus dados.</li>
          <li>Abra o <a href={GOVBR_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-wine underline">Assinador gov.br</a>, entre com sua conta gov.br (nível prata ou ouro) e envie o contrato.</li>
          <li>Assine e baixe o arquivo assinado que o gov.br devolve.</li>
          <li>Envie esse arquivo assinado aqui embaixo.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            disabled={!saved || !template}
            onClick={() => downloadContractPdf(fillContract(template ?? "", f), `contrato-anjohost-${digits(f.cpf) || "diarista"}.pdf`)}
          >
            <Download className="size-4" /> Baixar contrato
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <a href={GOVBR_URL} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Abrir gov.br</a>
          </Button>
        </div>
        {!saved && <p className="text-xs text-muted-foreground">Salve seus dados para baixar o contrato.</p>}
        {!template && <p className="text-xs text-muted-foreground">O contrato ainda não foi cadastrado pela Anjo Host.</p>}
        <div className="space-y-1.5 border-t pt-4">
          <Label className="flex items-center gap-2"><Upload className="size-4" /> Enviar contrato assinado (PDF)</Label>
          <Input type="file" accept="application/pdf" disabled={busy || !saved} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) upload(file); }} />
          {busy && <p className="text-xs text-muted-foreground">Conferindo a assinatura…</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Master / supervision ---------------- */

function CoursesAdmin({ isMaster }: { isMaster: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: courses = [] } = usePublishedCourses();
  const [title, setTitle] = useState("");
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("courses").insert({ title: title.trim(), position: courses.length }).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      setTitle("");
      navigate({ to: "/limpezas/cursos/$id", params: { id } });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <div className="space-y-6">
      {isMaster && (
        <form className="panel flex flex-wrap items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); if (title.trim().length >= 2) create.mutate(); }}>
          <div className="min-w-60 flex-1 space-y-1.5">
            <Label>Novo curso</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Padrão de limpeza Anjo Host" />
          </div>
          <Button type="submit" className="rounded-full" disabled={create.isPending}><Plus className="size-4" /> Criar curso</Button>
        </form>
      )}
      {courses.length === 0 ? (
        <p className="panel p-6 text-sm text-muted-foreground">{isMaster ? "Nenhum curso ainda. Crie o primeiro acima." : "Nenhum curso publicado."}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Link key={c.id} to="/limpezas/cursos/$id" params={{ id: c.id }} className="panel block p-5 hover:shadow-soft">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold">{c.title}</h3>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${c.published ? "bg-success-soft text-success" : "bg-secondary"}`}>{c.published ? "Publicado" : "Rascunho"}</span>
              </div>
              {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Nota mínima: {c.pass_score}%</p>
            </Link>
          ))}
        </div>
      )}
      {isMaster && <p className="text-xs text-muted-foreground">Só cursos publicados contam para liberar as diaristas.</p>}
    </div>
  );
}

const SAMPLE: ContractData = { full_name: "Maria da Silva", cpf: "12345678909", tax_type: "mei", mei_cnpj: "12345678000190", address: "Rua Exemplo, 100, Copacabana, Rio de Janeiro/RJ", phone: "(21) 99999-9999", email: "maria@exemplo.com" };

function ContractTemplateEditor() {
  const qc = useQueryClient();
  const { data: body } = useQuery({
    queryKey: ["contract-template"],
    queryFn: async () => (await supabase.from("contract_template").select("body").eq("id", 1).maybeSingle()).data?.body ?? "",
  });
  const [text, setText] = useState<string | null>(null);
  const value = text ?? body ?? "";
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("contract_template").upsert({ id: 1, body: value, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Contrato salvo."); qc.invalidateQueries({ queryKey: ["contract-template"] }); setText(null); },
    onError: (e) => toast.error((e as Error).message),
  });
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="panel space-y-3 p-5 lg:col-span-2">
        <div className="font-semibold">Texto do contrato</div>
        <Textarea rows={26} value={value} onChange={(e) => setText(e.target.value)} className="font-mono text-xs" />
        <div className="flex flex-wrap gap-2">
          <Button className="rounded-full" onClick={() => save.mutate()} disabled={save.isPending || text === null}>Salvar contrato</Button>
          <Button variant="outline" className="rounded-full" onClick={() => downloadContractPdf(fillContract(value, SAMPLE), "contrato-exemplo.pdf")}><Download className="size-4" /> Ver exemplo em PDF</Button>
        </div>
        <p className="text-xs text-muted-foreground">Contratos já assinados não mudam. A mudança vale para quem ainda vai baixar o contrato.</p>
      </div>
      <div className="panel space-y-2 p-5">
        <div className="font-semibold">Campos preenchidos automaticamente</div>
        <p className="text-sm text-muted-foreground">Escreva estes códigos no texto e o app troca pelos dados de cada diarista:</p>
        <ul className="space-y-1.5 text-sm">
          {PLACEHOLDERS.map((p) => (
            <li key={p.tag}><code className="rounded bg-secondary px-1.5 py-0.5 text-xs font-semibold">{p.tag}</code> <span className="text-muted-foreground">{p.desc}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const SOURCE: Record<string, string> = { existente: "já trabalhava", automatica: "terminou tudo", manual: "liberada pelo Master" };

function CleanersProgress({ isMaster }: { isMaster: boolean }) {
  const qc = useQueryClient();
  const { data: team = [] } = useTeam();
  const { data: courses = [] } = usePublishedCourses();
  const { data: attempts = [] } = useAttempts();
  const { data: contracts = [] } = useQuery({
    queryKey: ["all-contracts"],
    queryFn: async () => (await supabase.from("cleaner_contracts").select("*")).data ?? [],
  });
  const { data: clearances = [] } = useQuery({
    queryKey: ["all-clearance"],
    queryFn: async () => (await supabase.from("cleaner_clearance").select("*")).data ?? [],
  });
  const published = courses.filter((c) => c.published);
  const cleaners = team.filter((t) => t.roles.includes("cleaner"));
  const refresh = () => {
    ["team", "all-contracts", "all-clearance"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };
  const setClear = useMutation({
    mutationFn: async ({ uid, cleared }: { uid: string; cleared: boolean }) => {
      const { error } = await supabase.rpc("set_cleaner_clearance", { _uid: uid, _cleared: cleared });
      if (error) throw error;
    },
    onSuccess: (_d, v) => { toast.success(v.cleared ? "Diarista liberada." : "Diarista bloqueada para novas limpezas."); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });
  const reset = useMutation({
    mutationFn: async (uid: string) => {
      const { error } = await supabase.rpc("reset_cleaner_contract", { _uid: uid });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Pedimos nova assinatura. A diarista vai ver o contrato de novo."); refresh(); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (cleaners.length === 0) return <p className="panel p-6 text-sm text-muted-foreground">Nenhuma diarista cadastrada.</p>;
  return (
    <div className="panel overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr><th className="p-3">Diarista</th><th className="p-3">Cursos</th><th className="p-3">Contrato</th><th className="p-3">Situação</th><th className="p-3" /></tr>
        </thead>
        <tbody>
          {cleaners.map((p) => {
            const done = published.filter((c) => attempts.some((a) => a.user_id === p.id && a.course_id === c.id && a.passed)).length;
            const k = contracts.find((c) => c.user_id === p.id);
            const cl = clearances.find((c) => c.user_id === p.id);
            return (
              <tr key={p.id} className="border-b last:border-0">
                <td className="p-3">
                  <div className="font-semibold">{p.full_name}</div>
                  {k && <div className="text-xs text-muted-foreground">{k.tax_type === "mei" ? "MEI" : "CPF"}</div>}
                </td>
                <td className="p-3">{done} de {published.length}</td>
                <td className="p-3">
                  {k?.signed_at ? (
                    <div className="space-y-1">
                      <div>
                        <div>Diarista assinou em {new Date(k.signed_at).toLocaleDateString(locale())}</div>
                        <div className={`text-xs ${k.govbr_detected ? "text-success" : "text-warning"}`}>{k.govbr_detected ? "Assinatura gov.br encontrada" : "Assinatura digital de outro tipo — confira"}</div>
                      </div>
                      {k.company_signed_at ? (
                        <div>
                          <div>Anjo Host assinou em {new Date(k.company_signed_at).toLocaleDateString(locale())}</div>
                          <div className={`text-xs ${k.company_govbr_detected ? "text-success" : "text-warning"}`}>{k.company_govbr_detected ? "Assinatura gov.br encontrada" : "Assinatura digital de outro tipo — confira"}</div>
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-warning">Falta a assinatura da Anjo Host</div>
                      )}
                    </div>
                  ) : k ? "Dados preenchidos, falta assinar" : "Não começou"}
                </td>
                <td className="p-3">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cl ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>{cl ? "Liberada" : "Pendente"}</span>
                  {cl && <div className="mt-1 text-xs text-muted-foreground">{SOURCE[cl.source] ?? cl.source}</div>}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    {k?.signed_path && (
                      <Button size="sm" variant="outline" className="rounded-full" onClick={async () => { const u = await cadastrosUrl(k.company_signed_path ?? k.signed_path); if (u) window.open(u, "_blank", "noopener"); else toast.error("Arquivo não encontrado."); }}>Ver contrato</Button>
                    )}
                    {isMaster && k?.signed_path && !k.company_signed_at && (
                      <CompanySignDialog cleanerId={p.id} cleanerName={p.full_name ?? "diarista"} signedPath={k.signed_path} onDone={refresh} />
                    )}
                    {isMaster && k?.signed_at && (
                      <Button size="sm" variant="outline" className="rounded-full" disabled={reset.isPending} onClick={() => { if (window.confirm("Pedir que ela assine o contrato de novo?")) reset.mutate(p.id); }}>Pedir nova assinatura</Button>
                    )}
                    {isMaster && (cl ? (
                      <Button size="sm" variant="outline" className="rounded-full" disabled={setClear.isPending} onClick={() => { if (window.confirm("Bloquear esta diarista para novas limpezas?")) setClear.mutate({ uid: p.id, cleared: false }); }}>Bloquear</Button>
                    ) : (
                      <Button size="sm" className="rounded-full" disabled={setClear.isPending} onClick={() => { if (window.confirm("Liberar sem esperar cursos e contrato?")) setClear.mutate({ uid: p.id, cleared: true }); }}>Liberar</Button>
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="p-3 text-xs text-muted-foreground">Para conferir uma assinatura, abra o contrato e envie em validar.iti.gov.br.</p>
    </div>
  );
}

function CompanySignDialog({ cleanerId, cleanerName, signedPath, onDone }: { cleanerId: string; cleanerName: string; signedPath: string; onDone: () => void }) {
  const submit = useServerFn(submitCompanySignedContract);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function download() {
    const u = await cadastrosUrl(signedPath);
    if (!u) { toast.error("Arquivo não encontrado."); return; }
    const blob = await (await fetch(u)).blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `contrato-${cleanerName.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}-assinado-diarista.pdf`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function upload(file: File) {
    if (file.type && file.type !== "application/pdf") { toast.error("Envie o arquivo em PDF."); return; }
    setBusy(true);
    try {
      const path = `${cleanerId}/contrato-final-${crypto.randomUUID()}.pdf`;
      const { error } = await supabase.storage.from("cadastros").upload(path, file, { contentType: "application/pdf" });
      if (error) throw error;
      const r = await submit({ data: { cleanerId, path } });
      toast.success(r.govbr ? "Assinatura da Anjo Host registrada. O contrato está completo." : "Assinatura registrada, mas não parece ser do gov.br. Confira o arquivo.");
      setOpen(false);
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-full"><FileSignature className="size-4" /> Assinar pela Anjo Host</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Assinatura da Anjo Host</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">A Suellen assina no gov.br o mesmo arquivo que {cleanerName} enviou. Assim o contrato fica com as duas assinaturas.</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Baixe o contrato já assinado pela diarista.</li>
          <li>No <a href={GOVBR_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-wine underline">Assinador gov.br</a>, entre com a conta gov.br da Suellen e envie esse arquivo.</li>
          <li>Assine e baixe o arquivo que o gov.br devolve.</li>
          <li>Envie esse arquivo aqui embaixo.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="rounded-full" onClick={download}><Download className="size-4" /> Baixar contrato da diarista</Button>
          <Button asChild variant="outline" className="rounded-full"><a href={GOVBR_URL} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Abrir gov.br</a></Button>
        </div>
        <div className="space-y-1.5 border-t pt-4">
          <Label className="flex items-center gap-2"><Upload className="size-4" /> Enviar contrato com as duas assinaturas (PDF)</Label>
          <Input type="file" accept="application/pdf" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) upload(file); }} />
          {busy && <p className="text-xs text-muted-foreground">Conferindo as assinaturas…</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
