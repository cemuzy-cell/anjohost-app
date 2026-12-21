import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { useMe, useTeam } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/historico")({
  head: () => ({
    meta: [
      { title: "Histórico de alterações — Anjo Host" },
      { name: "description", content: "Registro de tudo que foi criado, alterado ou apagado no app, por pessoa." },
      { property: "og:title", content: "Histórico de alterações — Anjo Host" },
      { property: "og:description", content: "Registro de tudo que foi criado, alterado ou apagado no app, por pessoa." },
    ],
  }),
  component: History,
});

const TABLE: Record<string, string> = {
  apartments: "Apartamento", cleanings: "Limpeza", companies: "Empresa", price_table: "Preço",
  user_roles: "Perfil de acesso", profiles: "Pessoa", linen_rentals: "Enxoval", observations: "Observação",
  app_settings: "Check-list/permissões", company_integrations: "Integração", cleaning_media: "Foto/vídeo",
  professional_applications: "Cadastro de profissional", maintenance_tickets: "Chamado de manutenção",
};
const ACTION: Record<string, string> = { INSERT: "Criou", UPDATE: "Alterou", DELETE: "Apagou" };

function History() {
  const { data: me } = useMe();
  const { data: team = [] } = useTeam();
  const [who, setWho] = useState("");
  const [what, setWhat] = useState("");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["audit_log", who, what],
    enabled: !!me?.isMaster,
    queryFn: async () => {
      let q = supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(500);
      if (who === "sistema") q = q.is("user_id", null);
      else if (who) q = q.eq("user_id", who);
      if (what) q = q.eq("table_name", what);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  if (me && !me.isMaster) return <p className="text-sm text-muted-foreground">Apenas Master.</p>;
  const sel = "h-9 rounded-md border border-input bg-card px-2 text-sm";
  const name = (id: string | null) => (id ? team.find((t) => t.id === id)?.full_name ?? "Usuário" : "Sistema (sincronização)");

  return (
    <>
      <PageHeader eyebrow="Master" title="Histórico">
        <select className={sel} value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Todas as pessoas</option>
          <option value="sistema">Sistema</option>
          {team.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>
        <select className={sel} value={what} onChange={(e) => setWhat(e.target.value)}>
          <option value="">Tudo</option>
          {Object.entries(TABLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </PageHeader>
      <section className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="p-4">Quando</th><th className="p-4">Quem</th><th className="p-4">Ação</th><th className="p-4">O quê</th><th className="p-4">Detalhe</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap p-4">{new Date(r.created_at).toLocaleString(locale(), { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="p-4 font-medium">{name(r.user_id)}</td>
                <td className="p-4">{ACTION[r.action] ?? r.action}</td>
                <td className="p-4">{TABLE[r.table_name] ?? r.table_name}</td>
                <td className="p-4 text-muted-foreground">
                  {r.label ?? ""}{r.changed?.length ? ` · campos: ${r.changed.join(", ")}` : ""}
                </td>
              </tr>
            ))}
            {!isLoading && rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Nenhum registro ainda.</td></tr>}
          </tbody>
        </table>
      </section>
      <p className="mt-3 text-xs text-muted-foreground">Mostra os 500 registros mais recentes. O histórico começa a contar a partir de agora.</p>
    </>
  );
}
