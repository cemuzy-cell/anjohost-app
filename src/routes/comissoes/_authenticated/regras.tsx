import { createFileRoute } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Switch } from "@/modules/comissoes/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/comissoes/components/ui/select";
import { calcOptions, useMe, type Calc } from "@/modules/comissoes/lib/me";

export const Route = createFileRoute("/comissoes/_authenticated/regras")({
  head: () => ({ meta: [{ title: "Regras de comissionamento — Anjo Host Commission" }] }),
  component: Regras,
});

type Patch = { name?: string; calc_type?: Calc; value?: number; active?: boolean };

function Regras() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const rules = useQuery({
    queryKey: ["rules", "all"],
    queryFn: async () => (await supabase.from("commission_rules").select("*").order("name")).data ?? [],
  });
  const [n, setN] = useState({ name: "", calc_type: "percentual" as Calc, value: "" });

  const refresh = () => qc.invalidateQueries({ queryKey: ["rules"] });
  const save = useMutation({
    mutationFn: async (p: { id: string; patch: Patch }) => {
      const { error } = await supabase.from("commission_rules").update(p.patch).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); toast.success("Regra atualizada"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("commission_rules").insert({ name: n.name, calc_type: n.calc_type, value: Number(n.value || 0) });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setN({ name: "", calc_type: "percentual", value: "" }); toast.success("Regra criada"); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me && me.role !== "master") return <p className="text-muted-foreground">Somente o Master gerencia as regras.</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold">Regras de comissionamento</h1>
        <p className="text-muted-foreground">Defina percentual sobre a venda ou valor fixo por venda.</p>
      </div>
      <div className="space-y-3">
        {rules.data?.map((r) => (
          <RuleRow key={r.id} r={r} onSave={(patch) => save.mutate({ id: r.id, patch })} />
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); add.mutate(); }} className="grid gap-3 rounded-2xl border border-dashed bg-card p-4 md:grid-cols-12">
        <Input className="md:col-span-5" placeholder="Nova regra (ex.: Transfer aeroporto)" required value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <div className="md:col-span-3">
          <Select value={n.calc_type} onValueChange={(v) => setN({ ...n, calc_type: v as Calc })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{calcOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Input className="md:col-span-2" type="number" step="0.01" placeholder="Valor" value={n.value} onChange={(e) => setN({ ...n, value: e.target.value })} />
        <Button className="md:col-span-2" type="submit">Adicionar</Button>
      </form>
    </div>
  );
}

function RuleRow({ r, onSave }: { r: { id: string; name: string; calc_type: Calc; value: number; active: boolean }; onSave: (p: Patch) => void }) {
  const [name, setName] = useState(r.name);
  const [calc, setCalc] = useState<Calc>(r.calc_type);
  const [value, setValue] = useState(String(r.value));
  const [active, setActive] = useState(r.active);
  return (
    <div className="grid items-center gap-3 rounded-2xl border bg-card p-4 md:grid-cols-12">
      <Input className="md:col-span-5" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="md:col-span-3">
        <Select value={calc} onValueChange={(v) => setCalc(v as Calc)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{calcOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <Input className="md:col-span-2" type="number" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="flex items-center justify-end gap-3 md:col-span-2">
        <Switch checked={active} onCheckedChange={setActive} aria-label="Ativa" />
        <Button size="sm" onClick={() => onSave({ name, calc_type: calc, value: Number(value), active })}>Salvar</Button>
      </div>
    </div>
  );
}
