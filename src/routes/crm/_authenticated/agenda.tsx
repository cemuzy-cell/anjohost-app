import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import { Checkbox } from "@/modules/crm/components/ui/checkbox";
import { Button } from "@/modules/crm/components/ui/button";
import { tipoLabel, whatsappUrl } from "@/modules/crm/lib/leads";
import { fmtDataHora, useTarefaMutations, useTarefas, type Tarefa } from "@/modules/crm/lib/tarefas";

export const Route = createFileRoute("/crm/_authenticated/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda de tarefas — Anjo Host CRM" },
      { name: "description", content: "Pendências e agendamentos futuros dos leads da Anjo Host." },
      { property: "og:title", content: "Agenda de tarefas — Anjo Host CRM" },
      { property: "og:description", content: "Pendências e agendamentos futuros dos leads da Anjo Host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgendaPage,
});

function AgendaPage() {
  const { data: tarefas = [], isLoading } = useTarefas();
  const { toggle } = useTarefaMutations();
  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const leadDe = (id: string) => leads.find((l) => l.id === id);

  const agora = new Date();
  const fimHoje = new Date(agora); fimHoje.setHours(23, 59, 59, 999);
  const pend = tarefas.filter((t) => !t.concluida);
  const grupos: { titulo: string; itens: Tarefa[]; cor: string }[] = [
    { titulo: "Atrasadas", cor: "text-destructive", itens: pend.filter((t) => new Date(t.data_hora) < agora) },
    { titulo: "Hoje", cor: "text-primary", itens: pend.filter((t) => { const d = new Date(t.data_hora); return d >= agora && d <= fimHoje; }) },
    { titulo: "Próximas", cor: "text-foreground", itens: pend.filter((t) => new Date(t.data_hora) > fimHoje) },
    { titulo: "Concluídas", cor: "text-muted-foreground", itens: tarefas.filter((t) => t.concluida).reverse().slice(0, 30) },
  ];

  return (
    <div className="mx-auto max-w-3xl p-6">
      <Button asChild variant="ghost" size="sm"><Link to="/crm/leads"><ArrowLeft className="h-4 w-4" /> Voltar aos leads</Link></Button>
      <h1 className="mt-2 text-2xl font-semibold">Agenda de tarefas</h1>
      <p className="text-sm text-muted-foreground">Crie tarefas abrindo um lead no funil.</p>
      {isLoading && <p className="mt-6 text-sm text-muted-foreground">Carregando...</p>}
      {grupos.map((g) => (
        <section key={g.titulo} className="mt-6">
          <h2 className={`mb-2 text-sm font-semibold ${g.cor}`}>{g.titulo} ({g.itens.length})</h2>
          <div className="space-y-2">
            {g.itens.length === 0 && <p className="text-xs text-muted-foreground">Nada aqui.</p>}
            {g.itens.map((t) => {
              const l = leadDe(t.lead_id);
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
                  <Checkbox checked={t.concluida} onCheckedChange={(c) => toggle.mutate({ id: t.id, concluida: !!c })} />
                  <div className="min-w-0 flex-1">
                    <p className={`font-medium ${t.concluida ? "line-through text-muted-foreground" : ""}`}>{t.titulo}</p>
                    <p className="text-xs text-muted-foreground">{fmtDataHora(t.data_hora)}{l && ` · ${l.proprietario} · ${l.bairro} · ${tipoLabel(l.tipo)}`}</p>
                  </div>
                  {l && (
                    <a href={whatsappUrl(l.celular)} target="_blank" rel="noreferrer" className="rounded p-1.5 text-success hover:bg-muted" aria-label="WhatsApp">
                      <MessageCircle className="h-4 w-4" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
