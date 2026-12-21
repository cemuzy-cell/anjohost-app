import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { Input } from "@/modules/comissoes/components/ui/input";
import { Label } from "@/modules/comissoes/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/comissoes/components/ui/select";
import { StatusBadge, Stat } from "@/modules/comissoes/components/StatusBadge";
import { brl, ruleLabel, suggestCommission, useMe } from "@/modules/comissoes/lib/me";

export const Route = createFileRoute("/comissoes/_authenticated/painel")({
  head: () => ({ meta: [{ title: "Minhas comissões — Anjo Host Commission" }] }),
  component: Painel,
});

function GroupMonthly() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const q = useQuery({
    queryKey: ["commissions", "group", month],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("group_monthly_totals", { _month: `${month}-01` });
      if (error) throw error;
      return data ?? [];
    },
  });
  const rows = q.data ?? [];
  const total = rows.reduce((a, r) => a + Number(r.total), 0);
  return (
    <div className="rounded-2xl border bg-card p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Comissões em grupo do mês</h2>
        <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-auto w-44" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {rows.map((r) => (
          <Stat key={r.rule_id} label={`${r.rule_name} (${r.entries})`} value={brl(r.total)} tone="text-success" />
        ))}
        <Stat label="Total do grupo (validado)" value={brl(total)} tone="text-primary" />
      </div>
      {rows.some((r) => Number(r.pending) > 0) && (
        <p className="mt-3 text-xs text-muted-foreground">
          Aguardando validação: {brl(rows.reduce((a, r) => a + Number(r.pending), 0))}
        </p>
      )}
    </div>
  );
}

function Painel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const rules = useQuery({
    queryKey: ["rules", "active"],
    queryFn: async () => (await supabase.from("commission_rules").select("*").eq("active", true).order("name")).data ?? [],
  });
  const mine = useQuery({
    queryKey: ["commissions", "mine", me?.id],
    enabled: !!me,
    queryFn: async () =>
      (await supabase.from("commissions").select("*, commission_rules(name)").eq("operator_id", me!.id).order("created_at", { ascending: false })).data ?? [],
  });

  const [ruleId, setRuleId] = useState("");
  const [sale, setSale] = useState("");
  const [comm, setComm] = useState("");
  const [desc, setDesc] = useState("");
  const [qty, setQty] = useState("1");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const rule = rules.data?.find((r) => r.id === ruleId);
  const isUnit = rule?.calc_type === "por_unidade";
  const isManual = rule?.calc_type === "manual";
  function recalc(rid: string, s: string, q = qty) {
    const r = rules.data?.find((x) => x.id === rid);
    if (!r) return;
    const v = suggestCommission(r.calc_type, Number(r.value), Number(s || 0), Number(q || 0));
    setComm(v === null ? "" : String(v));
  }

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("commissions").insert({
        operator_id: me!.id,
        rule_id: ruleId,
        sale_value: Number(sale || 0),
        commission_value: Number(comm || 0),
        description: desc || null,
        sale_date: date,
        quantity: isUnit ? Number(qty || 0) : null,
        address: isUnit ? address || null : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Comissão enviada para validação");
      setSale(""); setComm(""); setDesc(""); setQty("1"); setAddress("");
      qc.invalidateQueries({ queryKey: ["commissions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("commissions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["commissions"] }),
  });

  const list = mine.data ?? [];
  const sum = (s: string) => list.filter((c) => c.status === s).reduce((a, c) => a + Number(c.commission_value), 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold">Olá, {me?.name?.split(" ")[0]}</h1>
        <p className="text-muted-foreground">Lance suas vendas e acompanhe a validação.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Validadas" value={brl(sum("validada"))} tone="text-success" />
        <Stat label="Pendentes" value={brl(sum("pendente"))} tone="text-warning" />
        <Stat label="Recusadas" value={brl(sum("recusada"))} tone="text-destructive" />
      </div>
      <GroupMonthly />

      <form
        onSubmit={(e) => { e.preventDefault(); if (!ruleId) { toast.error("Escolha o tipo de venda"); return; } create.mutate(); }}
        className="grid gap-4 rounded-2xl border bg-card p-6 md:grid-cols-6"
      >
        <h2 className="text-lg font-semibold md:col-span-6">Lançar nova comissão</h2>
        <div className="space-y-2 md:col-span-2">
          <Label>Tipo de venda</Label>
          <Select value={ruleId} onValueChange={(v) => { setRuleId(v); recalc(v, sale); }}>
            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>
              {rules.data?.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name} · {ruleLabel(r.calc_type, r.value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Data</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {isUnit ? (
          <div className="space-y-2">
            <Label>Quantidade</Label>
            <Input type="number" min="1" step="1" required value={qty} onChange={(e) => { setQty(e.target.value); recalc(ruleId, sale, e.target.value); }} />
          </div>
        ) : (
          <div className="space-y-2">
            <Label>Valor da venda (R$)</Label>
            <Input type="number" step="0.01" min="0" value={sale} onChange={(e) => { setSale(e.target.value); recalc(ruleId, e.target.value); }} />
          </div>
        )}
        <div className="space-y-2 md:col-span-2">
          <Label>Valor da comissão (R$)</Label>
          <Input type="number" step="0.01" min="0" required value={comm} onChange={(e) => setComm(e.target.value)} />
          {rule && <p className="text-xs text-muted-foreground">{isManual ? "Informe o valor — a supervisão confirma." : "Sugerido pela regra — você pode ajustar."}</p>}
        </div>
        {isUnit && (
          <div className="space-y-2 md:col-span-6">
            <Label>Endereço</Label>
            <Input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Rua, número, bairro, cidade" />
          </div>
        )}
        <div className="space-y-2 md:col-span-5">
          <Label>Descrição (hóspede, reserva, imóvel...)</Label>
          <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <Button type="submit" className="self-end" disabled={create.isPending}>Enviar</Button>
      </form>

      <div className="overflow-x-auto rounded-2xl border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground">
            <tr className="border-b"><th className="p-4">Data</th><th>Tipo</th><th>Descrição</th><th>Venda</th><th>Comissão</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="border-b last:border-0">
                <td className="p-4">{new Date(c.sale_date + "T12:00").toLocaleDateString(locale())}</td>
                <td>{c.commission_rules?.name ?? "—"}</td>
                <td className="text-muted-foreground">{c.description}{c.quantity != null && <div className="text-xs">Qtd.: {c.quantity}{c.address && ` · ${c.address}`}</div>}{c.review_note && <div className="text-xs">Obs.: {c.review_note}</div>}</td>
                <td>{brl(c.sale_value)}</td>
                <td className="font-medium">{brl(c.commission_value)}</td>
                <td><StatusBadge status={c.status} /></td>
                <td className="pr-4 text-right">
                  {c.status === "pendente" && <Button variant="ghost" size="sm" onClick={() => remove.mutate(c.id)}>Excluir</Button>}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Nenhuma comissão lançada ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
