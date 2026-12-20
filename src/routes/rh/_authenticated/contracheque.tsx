import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Trash2, Upload } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";

export const Route = createFileRoute("/rh/_authenticated/contracheque")({
  head: () => ({ meta: [{ title: "Contracheque — Anjo Host ERP" }, { name: "description", content: "Contracheques em PDF dos funcionários." }] }),
  component: Page,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function Page() {
  const { data: me } = useMe();
  const staff = !!(me?.isMaster || me?.isRH);
  const qc = useQueryClient();
  const [recordId, setRecordId] = useState("");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const recs = useQuery({ queryKey: ["recs-min"], queryFn: async () => ((await db.from("employee_records").select("id, full_name").order("full_name")).data ?? []) as { id: string; full_name: string }[] });
  const list = useQuery({ queryKey: ["payslips"], queryFn: async () => ((await db.from("payslips").select("id, record_id, month, file_path, employee_records(full_name)").order("month", { ascending: false })).data ?? []) as { id: string; month: string; file_path: string; employee_records: { full_name: string } | null }[] });

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!recordId || !file) return void toast.error("Escolha o funcionário e o PDF.");
    setBusy(true);
    const path = `${recordId}/${month}-${Date.now()}.pdf`;
    const up = await supabase.storage.from("payslips").upload(path, file, { contentType: "application/pdf" });
    if (!up.error) {
      const { error } = await db.from("payslips").insert({ record_id: recordId, month, file_path: path });
      if (error) toast.error("Erro ao salvar."); else { toast.success("Contracheque enviado."); setFile(null); }
    } else toast.error("Erro ao enviar o arquivo.");
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["payslips"] });
  }
  async function open(path: string) {
    const { data } = await supabase.storage.from("payslips").createSignedUrl(path, 120);
    if (data) window.open(data.signedUrl, "_blank");
  }
  async function remove(id: string, path: string) {
    if (!confirm("Remover este contracheque?")) return;
    await supabase.storage.from("payslips").remove([path]);
    await db.from("payslips").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["payslips"] });
  }
  const fmt = (m: string) => m.split("-").reverse().join("/");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="text-3xl font-semibold">Contracheque</h1>
      {staff && (
        <form onSubmit={upload} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-4 sm:items-end">
          <select className="h-9 rounded-md border bg-background px-2 text-sm sm:col-span-2" value={recordId} onChange={(e) => setRecordId(e.target.value)}>
            <option value="">Funcionário...</option>
            {(recs.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}
          </select>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <Input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Button disabled={busy} className="sm:col-span-4"><Upload className="mr-1 h-4 w-4" /> {busy ? "Enviando..." : "Enviar PDF"}</Button>
        </form>
      )}
      <div className="rounded-xl border bg-card">
        {(list.data ?? []).map((p) => (
          <div key={p.id} className="flex items-center justify-between border-b p-3 last:border-0">
            <div><p className="font-medium">{p.employee_records?.full_name}</p><p className="text-sm text-muted-foreground">{fmt(p.month)}</p></div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => open(p.file_path)}><Download className="mr-1 h-4 w-4" /> Abrir</Button>
              {staff && <Button size="icon" variant="ghost" onClick={() => remove(p.id, p.file_path)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
            </div>
          </div>
        ))}
        {list.data?.length === 0 && <p className="p-6 text-center text-muted-foreground">Nenhum contracheque.</p>}
      </div>
    </div>
  );
}
