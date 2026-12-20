import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/_authenticated/convenios")({
  head: () => ({ meta: [{ title: "Convênios — Anjo Host ERP" }, { name: "description", content: "Convênios e parcerias Anjo Host." }] }),
  component: Page,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const blank = { name: "", category: "", discount: "", contact: "", description: "" };
type P = typeof blank & { id: string };

function Page() {
  const { data: me } = useMe();
  const staff = !!(me?.isMaster || me?.isRH);
  const qc = useQueryClient();
  const [f, setF] = useState(blank);
  const list = useQuery({ queryKey: ["partnerships"], queryFn: async () => ((await db.from("partnerships").select("*").order("name")).data ?? []) as P[] });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return void toast.error("Informe o nome.");
    const { error } = await db.from("partnerships").insert(f);
    if (error) return void toast.error("Erro ao salvar.");
    setF(blank);
    qc.invalidateQueries({ queryKey: ["partnerships"] });
  }
  async function remove(id: string) {
    if (!confirm("Remover este convênio?")) return;
    await db.from("partnerships").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["partnerships"] });
  }
  const In = (k: keyof typeof blank, label: string, span = "") => (
    <div className={`space-y-1 ${span}`}><Label className="text-xs">{label}</Label><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-3xl font-semibold">Convênios e parcerias</h1>
      {staff && (
        <form onSubmit={save} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-4 sm:items-end">
          {In("name", "Nome", "sm:col-span-2")}{In("category", "Categoria")}{In("discount", "Desconto / vantagem")}
          {In("contact", "Contato")}{In("description", "Descrição", "sm:col-span-2")}
          <Button>Cadastrar</Button>
        </form>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(list.data ?? []).map((p) => (
          <div key={p.id} className="rounded-xl border bg-card p-5">
            <div className="flex items-start justify-between">
              <div><p className="text-lg font-semibold">{p.name}</p>{p.category && <p className="text-xs uppercase text-primary">{p.category}</p>}</div>
              {staff && <button aria-label="Remover" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></button>}
            </div>
            {p.discount && <p className="mt-2 font-medium">{p.discount}</p>}
            {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
            {p.contact && <p className="mt-2 text-sm">{p.contact}</p>}
          </div>
        ))}
        {list.data?.length === 0 && <p className="text-muted-foreground">Nenhum convênio cadastrado.</p>}
      </div>
    </div>
  );
}
