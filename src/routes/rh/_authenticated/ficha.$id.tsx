import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Plus, Printer, Trash2 } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/_authenticated/ficha/$id")({
  head: () => ({ meta: [{ title: "Ficha do funcionário — Anjo Host ERP" }, { name: "description", content: "Dados cadastrais do funcionário." }] }),
  component: Ficha,
});

type Dep = { name: string; relation: string; birth_date: string; cpf: string };
const fields = ["full_name", "cargo", "situacao", "cpf", "rg", "birth_date", "phone", "cep", "street", "number", "complement", "district", "city", "state", "admission_date", "salary", "bank", "agency", "account", "account_type", "pix", "jornada_entrada", "jornada_saida_intervalo", "jornada_volta_intervalo", "jornada_saida", "jornada_dias"] as const;
type Rec = Record<(typeof fields)[number], string> & { dependents: Dep[] };
const empty = (): Rec => ({ ...Object.fromEntries(fields.map((f) => [f, ""])), dependents: [] }) as unknown as Rec;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function Ficha() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [rec, setRec] = useState<Rec>(empty());
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["ficha", id],
    queryFn: async () => {
      const { data: record } = await db.from("employee_records").select("*").eq("id", id).maybeSingle();
      return { record };
    },
  });

  useEffect(() => {
    const r = q.data?.record;
    if (!r) return;
    const next = empty();
    fields.forEach((f) => (next[f] = r[f] == null ? "" : String(r[f])));
    next.dependents = Array.isArray(r.dependents) ? r.dependents : [];
    setRec(next);
  }, [q.data]);

  const set = (f: (typeof fields)[number], v: string) => setRec((r) => ({ ...r, [f]: v }));
  const setDep = (i: number, patch: Partial<Dep>) => setRec((r) => ({ ...r, dependents: r.dependents.map((d, j) => (j === i ? { ...d, ...patch } : d)) }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload: Record<string, unknown> = { id, dependents: rec.dependents.filter((d) => d.name.trim()), updated_at: new Date().toISOString() };
    fields.forEach((f) => {
      const v = rec[f].trim();
      payload[f] = v === "" ? (f === "full_name" ? "" : f === "situacao" ? "Trabalhando" : null) : f === "salary" ? Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v) : v;
    });
    const { error } = await db.from("employee_records").upsert(payload);
    setBusy(false);
    if (error) { toast.error("Sem permissão ou dados inválidos."); return; }
    toast.success("Ficha salva.");
    qc.invalidateQueries({ queryKey: ["ficha", id] });
  }

  const F = ({ f, label, type = "text", span = "" }: { f: (typeof fields)[number]; label: string; type?: string; span?: string }) => (
    <div className={`space-y-1 ${span}`}>
      <Label className="text-xs">{label}</Label>
      <Input type={type} value={rec[f]} onChange={(e) => set(f, e.target.value)} />
    </div>
  );
  const sec = "grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <form onSubmit={save} className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to="/rh/cadastros" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Cadastros</Link>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" /> Imprimir</Button>
          <Button type="submit" disabled={busy}>{busy ? "Salvando..." : "Salvar ficha"}</Button>
        </div>
      </div>
      <div>
        <h1 className="text-3xl font-semibold">Ficha de cadastro</h1>
        <p className="text-muted-foreground">{rec.full_name}{q.data?.record?.user_id ? " · com acesso" : " · sem acesso ao sistema"}</p>
      </div>

      <section className={sec}>
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Documentos e contato</h2>
        {F({f: "full_name", label: "Nome completo", span: "sm:col-span-2"})}{F({f: "cargo", label: "Cargo"})}{F({f: "situacao", label: "Situação"})}
        {F({f: "cpf", label: "CPF"})}{F({f: "rg", label: "RG"})}{F({f: "birth_date", label: "Data de nascimento", type: "date"})}{F({f: "phone", label: "Telefone"})}
      </section>

      <section className={sec}>
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Endereço</h2>
        {F({f: "cep", label: "CEP"})}{F({f: "street", label: "Rua", span: "lg:col-span-2"})}{F({f: "number", label: "Número"})}
        {F({f: "complement", label: "Complemento"})}{F({f: "district", label: "Bairro"})}{F({f: "city", label: "Cidade"})}{F({f: "state", label: "UF"})}
      </section>

      <section className={sec}>
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Contrato</h2>
        {F({f: "admission_date", label: "Data de admissão", type: "date"})}{F({f: "salary", label: "Salário (R$)"})}
      </section>

      <section className={sec}>
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Jornada de trabalho</h2>
        {F({f: "jornada_entrada", label: "Entrada", type: "time"})}{F({f: "jornada_saida_intervalo", label: "Saída intervalo", type: "time"})}{F({f: "jornada_volta_intervalo", label: "Volta intervalo", type: "time"})}{F({f: "jornada_saida", label: "Saída", type: "time"})}
        {F({f: "jornada_dias", label: "Dias de trabalho (ex.: Seg a Sex, Sáb até 12h)", span: "sm:col-span-2 lg:col-span-4"})}
      </section>

      <section className={sec}>
        <h2 className="font-semibold sm:col-span-2 lg:col-span-4">Dados bancários</h2>
        {F({f: "bank", label: "Banco"})}{F({f: "agency", label: "Agência"})}{F({f: "account", label: "Conta"})}
        <div className="space-y-1">
          <Label className="text-xs">Tipo de conta</Label>
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={rec.account_type} onChange={(e) => set("account_type", e.target.value)}>
            <option value="">—</option><option value="corrente">Corrente</option><option value="poupanca">Poupança</option><option value="salario">Salário</option>
          </select>
        </div>
        {F({f: "pix", label: "Chave PIX", span: "sm:col-span-2"})}
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Dependentes</h2>
          <Button type="button" size="sm" variant="outline" className="print:hidden" onClick={() => setRec((r) => ({ ...r, dependents: [...r.dependents, { name: "", relation: "", birth_date: "", cpf: "" }] }))}><Plus className="mr-1 h-4 w-4" /> Adicionar</Button>
        </div>
        {rec.dependents.length === 0 && <p className="text-sm text-muted-foreground">Nenhum dependente.</p>}
        {rec.dependents.map((d, i) => (
          <div key={i} className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <div className="space-y-1"><Label className="text-xs">Nome</Label><Input value={d.name} onChange={(e) => setDep(i, { name: e.target.value })} /></div>
            <div className="space-y-1"><Label className="text-xs">Parentesco</Label><Input value={d.relation} onChange={(e) => setDep(i, { relation: e.target.value })} /></div>
            <div className="space-y-1"><Label className="text-xs">Nascimento</Label><Input type="date" value={d.birth_date} onChange={(e) => setDep(i, { birth_date: e.target.value })} /></div>
            <div className="space-y-1"><Label className="text-xs">CPF</Label><Input value={d.cpf} onChange={(e) => setDep(i, { cpf: e.target.value })} /></div>
            <Button type="button" size="icon" variant="ghost" className="print:hidden" onClick={() => setRec((r) => ({ ...r, dependents: r.dependents.filter((_, j) => j !== i) }))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </section>
    </form>
  );
}
