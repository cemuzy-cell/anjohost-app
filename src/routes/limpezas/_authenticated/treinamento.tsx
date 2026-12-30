import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Switch } from "@/modules/limpezas/components/ui/switch";
import { useMe, useTeam } from "@/modules/limpezas/lib/app";
import { PERM_LABEL, setPreview, useSettings, type CleanerPerms } from "@/modules/limpezas/lib/settings";

export const Route = createFileRoute("/limpezas/_authenticated/treinamento")({
  head: () => ({
    meta: [
      { title: "Visão limpeza e check-list — Anjo Host" },
      { name: "description", content: "Edite o check-list e o que as faxineiras veem, e veja o app como elas." },
      { property: "og:title", content: "Visão limpeza e check-list — Anjo Host" },
      { property: "og:description", content: "Edite o check-list e o que as faxineiras veem, e veja o app como elas." },
    ],
  }),
  component: Training,
});

function Training() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const { data: team = [] } = useTeam();
  const { data: settings } = useSettings();
  const [items, setItems] = useState<string[]>([]);
  const [perms, setPerms] = useState<CleanerPerms | null>(null);
  const [newItem, setNewItem] = useState("");
  const cleaners = team.filter((t) => t.roles.includes("cleaner"));

  useEffect(() => {
    if (settings) { setItems(settings.checklist); setPerms(settings.perms); }
  }, [settings]);

  const save = useMutation({
    mutationFn: async (patch: { checklist?: string[]; cleaner_perms?: CleanerPerms }) => {
      const { error } = await supabase.from("app_settings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["app_settings"] }); toast.success("Salvo"); },
    onError: (e) => toast.error((e as Error).message),
  });

  if (me && me.realRole !== "supervisor") return <p className="text-sm text-muted-foreground">Apenas a supervisão.</p>;
  if (!perms) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  const move = (i: number, d: number) => {
    const n = [...items]; const j = i + d;
    if (j < 0 || j >= n.length) return;
    const t = n[i]!; n[i] = n[j]!; n[j] = t; setItems(n);
  };

  return (
    <>
      <PageHeader eyebrow="Treinamento" title="Visão limpeza" />
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel p-5 lg:col-span-12">
          <span className="eyebrow">Ver o app como uma faxineira</span>
          <p className="mt-1 text-sm text-muted-foreground">Abre exatamente a tela dela, com as limpezas dela. Nada que você clicar é salvo.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {cleaners.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma faxineira cadastrada ainda (crie em Equipe).</p>}
            {cleaners.map((c) => (
              <Button key={c.id} variant="outline" className="rounded-full" onClick={() => { setPreview({ cleanerId: c.id, name: c.full_name ?? "Faxineira" }); navigate({ to: "/limpezas/painel" }); }}>
                <Eye className="size-4" /> {c.full_name}
              </Button>
            ))}
          </div>
        </section>

        <section className="panel p-5 lg:col-span-6">
          <span className="eyebrow">Check-list padrão</span>
          <p className="mt-1 text-sm text-muted-foreground">Vale para as próximas limpezas criadas (manuais e automáticas).</p>
          <ul className="mt-3 space-y-2">
            {items.map((it, i) => (
              <li key={i} className="flex items-center gap-2">
                <Input value={it} onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))} />
                <Button size="icon" variant="ghost" aria-label="Subir" onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Descer" onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>
              </li>
            ))}
          </ul>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) { setItems([...items, newItem.trim()]); setNewItem(""); } }}>
            <Input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Novo item" />
            <Button type="submit" size="icon" className="shrink-0 rounded-full" aria-label="Adicionar"><Plus className="size-4" /></Button>
          </form>
          <Button className="mt-4 rounded-full" onClick={() => save.mutate({ checklist: items.map((s) => s.trim()).filter(Boolean) })}>Salvar check-list</Button>
        </section>

        <section className="panel p-5 lg:col-span-6">
          <span className="eyebrow">O que as faxineiras veem e fazem</span>
          <ul className="mt-3 divide-y">
            {(Object.keys(PERM_LABEL) as (keyof CleanerPerms)[]).map((k) => (
              <li key={k} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-semibold">{PERM_LABEL[k].title}</p>
                  <p className="text-xs text-muted-foreground">{PERM_LABEL[k].desc}</p>
                </div>
                <SwitchSalvar valor={perms[k]} onSalvar={async (v) => { const n = { ...perms, [k]: v }; await save.mutateAsync({ cleaner_perms: n }); setPerms(n); }} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
