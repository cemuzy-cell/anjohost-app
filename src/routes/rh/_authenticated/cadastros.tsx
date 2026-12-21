import { locale, moeda } from "@/lib/i18n";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Input } from "@/modules/rh/components/ui/input";

export const Route = createFileRoute("/rh/_authenticated/cadastros")({
  head: () => ({ meta: [{ title: "Cadastros — Anjo Host ERP" }, { name: "description", content: "Todas as fichas de cadastro dos funcionários." }] }),
  component: Cadastros,
});

type Row = { id: string; full_name: string; cargo: string | null; situacao: string; cpf: string | null; phone: string | null; admission_date: string | null; salary: number | null; user_id: string | null };

function Cadastros() {
  const [term, setTerm] = useState("");
  const { data: me } = useMe();
  const canEdit = !!(me?.isMaster || me?.isRH);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  async function novo() {
    const { data, error } = await db.from("employee_records").insert({ full_name: "Novo funcionário" }).select("id").single();
    if (error) return void toast.error("Sem permissão para cadastrar.");
    navigate({ to: "/rh/ficha/$id", params: { id: data.id } });
  }
  async function remover(r: Row) {
    if (!confirm(`Remover o cadastro de ${r.full_name}? Essa ação não pode ser desfeita.`)) return;
    const { error } = await db.from("employee_records").delete().eq("id", r.id);
    if (error) return void toast.error("Sem permissão para remover.");
    toast.success(r.user_id ? "Cadastro removido. O acesso ao sistema continua ativo." : "Cadastro removido.");
    qc.invalidateQueries({ queryKey: ["cadastros"] });
  }
  const q = useQuery({
    queryKey: ["cadastros"],
    queryFn: async () =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((await (supabase as any).from("employee_records").select("id, full_name, cargo, situacao, cpf, phone, admission_date, salary, user_id").order("full_name")).data ?? []) as Row[],
  });
  const t = term.toLowerCase();
  const rows = (q.data ?? []).filter((r) => !t || [r.full_name, r.cpf, r.cargo, r.situacao].some((v) => v?.toLowerCase().includes(t)));
  const fmtDate = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Cadastros</h1>
        {canEdit && <Button onClick={novo}><Plus className="mr-1 h-4 w-4" /> Cadastrar funcionário</Button>}
      </div>
      <p className="text-muted-foreground">{q.data?.length ?? 0} funcionários cadastrados</p>
      <div className="relative mt-5 max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Buscar por nome, CPF, cargo ou situação" value={term} onChange={(e) => setTerm(e.target.value)} />
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr><th className="p-3">Nome</th><th className="p-3">CPF</th><th className="p-3">Cargo</th><th className="p-3">Admissão</th><th className="p-3">Salário</th><th className="p-3">Telefone</th><th className="p-3">Situação</th><th className="p-3">Acesso</th><th className="p-3"></th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-3 font-medium">{r.full_name}</td>
                <td className="p-3">{r.cpf ?? "—"}</td>
                <td className="p-3">{r.cargo ?? "—"}</td>
                <td className="p-3">{fmtDate(r.admission_date)}</td>
                <td className="p-3">{r.salary != null ? Number(r.salary).toLocaleString(locale(), { style: "currency", currency: moeda() }) : "—"}</td>
                <td className="p-3">{r.phone ?? "—"}</td>
                <td className="p-3">{r.situacao}</td>
                <td className="p-3">{r.user_id ? "✓" : <span className="text-muted-foreground">sem acesso</span>}</td>
                <td className="p-3"><Link to="/rh/ficha/$id" params={{ id: r.id }} className="text-primary hover:underline">Abrir ficha</Link></td>
                <td className="p-3">{canEdit && <button type="button" aria-label="Remover" onClick={() => remover(r)} className="text-destructive hover:opacity-70"><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={10} className="p-6 text-center text-muted-foreground">Nenhum cadastro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
