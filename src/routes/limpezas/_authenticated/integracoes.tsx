import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { importListings, syncNow } from "@/modules/limpezas/lib/sync.functions";
import { saveSheetLink, syncSheetNow } from "@/modules/limpezas/lib/sheets.functions";
import { useApartments, useCompanies, useMe } from "@/modules/limpezas/lib/app";

export const Route = createFileRoute("/limpezas/_authenticated/integracoes")({
  head: () => ({
    meta: [
      { title: "Integração com channel manager — Anjo Host" },
      { name: "description", content: "Conecte a Guesty ou links de calendário para criar limpezas automaticamente." },
      { property: "og:title", content: "Integração com channel manager — Anjo Host" },
      { property: "og:description", content: "Conecte a Guesty ou links de calendário para criar limpezas automaticamente." },
    ],
  }),
  component: Integrations,
});

function Integrations() {
  const { data: me } = useMe();
  const isSup = me?.role === "supervisor";
  const { data: companies = [] } = useCompanies();
  const [companyId, setCompanyId] = useState<string>("");
  const effectiveCompany = isSup ? companyId : (me?.profile?.company_id ?? "");
  const qc = useQueryClient();
  const sync = useServerFn(syncNow);
  const importFn = useServerFn(importListings);
  const imp = useMutation({
    mutationFn: () => importFn({ data: { companyId: effectiveCompany || null } }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["apartments"] });
      qc.invalidateQueries({ queryKey: ["cleanings"] });
      qc.invalidateQueries({ queryKey: ["reservations"] });
      toast.success(`${r.total} imóveis na Guesty: ${r.created} novo(s), ${r.updated} atualizado(s). ${r.cleanings} limpeza(s) criada(s).`);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const run = useMutation({
    mutationFn: () => sync(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["apartments"] });
      qc.invalidateQueries({ queryKey: ["cleanings"] });
      toast.success(`${r.created} limpeza(s) nova(s) criada(s) em ${r.apartments} apartamento(s).`);
      if (r.errors.length) toast.error(r.errors.slice(0, 3).join("\n"));
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <>
      <PageHeader eyebrow="Calendário automático" title="Channel manager">
        <Button variant="outline" className="rounded-full" onClick={() => imp.mutate()} disabled={imp.isPending || !effectiveCompany}>
          <RefreshCw className={`size-4 ${imp.isPending ? "animate-spin" : ""}`} /> Importar apartamentos e reservas da Guesty
        </Button>
        <Button className="rounded-full" onClick={() => run.mutate()} disabled={run.isPending}>
          <RefreshCw className={`size-4 ${run.isPending ? "animate-spin" : ""}`} /> Sincronizar agora
        </Button>
      </PageHeader>
      <p className="mb-6 max-w-2xl text-sm text-muted-foreground">
        As reservas são lidas a cada 3 horas e uma limpeza de check-out é criada automaticamente na data de saída de cada hóspede (próximos 90 dias).
      </p>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel p-5 lg:col-span-4">
          <span className="eyebrow">API Guesty</span>
          {isSup && (
            <div className="mt-3 space-y-1.5">
              <Label>Empresa</Label>
              <select className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">Selecione…</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          {effectiveCompany ? (
            <GuestyForm key={effectiveCompany} companyId={effectiveCompany} />
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {isSup ? "Escolha uma empresa para configurar." : "Sua conta ainda não está ligada a uma empresa. Fale com a Anjo Host."}
            </p>
          )}
        </section>
        <section className="panel overflow-x-auto lg:col-span-8">
          <h2 className="border-b px-5 py-3 text-xl font-bold">Apartamentos</h2>
          <ApartmentLinks companyId={isSup ? companyId || null : null} />
        </section>
      </div>
      {isSup && <SheetPanel isMaster={!!me?.isMaster} />}
    </>
  );
}

function SheetPanel({ isMaster }: { isMaster: boolean }) {
  const qc = useQueryClient();
  const { data: cfg } = useQuery({
    queryKey: ["sheet_sync"],
    queryFn: async () => (await supabase.from("sheet_sync").select("*").eq("id", 1).maybeSingle()).data,
  });
  const { data: companies = [] } = useCompanies();
  const [link, setLink] = useState("");
  const syncFn = useServerFn(syncSheetNow);
  const saveFn = useServerFn(saveSheetLink);
  const run = useMutation({
    mutationFn: () => syncFn(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["sheet_sync"] });
      qc.invalidateQueries({ queryKey: ["cleanings"] });
      qc.invalidateQueries({ queryKey: ["apartments"] });
      toast.success(`Planilha lida: ${r.created} limpeza(s) nova(s), ${r.updated} atualizada(s), ${r.cancelled} cancelada(s). Enviadas à planilha: ${r.sentNew} nova(s), ${r.sentChanged} alterada(s), ${r.removedFromSheet} removida(s).`);
      if (r.errors.length) toast.error(r.errors.slice(0, 3).join("\n"));
    },
    onError: (e) => { qc.invalidateQueries({ queryKey: ["sheet_sync"] }); toast.error((e as Error).message); },
  });
  const save = useMutation({
    mutationFn: () => saveFn({ data: { link } }),
    onSuccess: (r) => { toast.success(`Planilha "${r.title}" ligada.`); setLink(""); qc.invalidateQueries({ queryKey: ["sheet_sync"] }); },
    onError: (e) => toast.error((e as Error).message),
  });
  async function setTab(id: string, tab: string) {
    const { error } = await supabase.from("companies").update({ sheet_tab: tab.trim() || null }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["companies"] }); }
  }
  const ok = cfg?.last_status?.startsWith("OK");
  return (
    <section className="panel mt-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="eyebrow">Google Planilhas</span>
          <h2 className="text-xl font-bold">Planilha de faturamento</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Cada aba é uma empresa. As linhas viram limpezas no calendário e o que muda no app volta para a planilha (limpezas do mês da planilha). A leitura roda sozinha a cada hora.
          </p>
        </div>
        <Button className="rounded-full" onClick={() => run.mutate()} disabled={run.isPending || !cfg?.spreadsheet_id}>
          <RefreshCw className={`size-4 ${run.isPending ? "animate-spin" : ""}`} /> Sincronizar planilha agora
        </Button>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-2 text-sm">
          <div><span className="text-muted-foreground">Planilha:</span> <strong>{cfg?.title ?? "nenhuma"}</strong></div>
          {cfg?.last_sync_at && (
            <div>
              <span className="text-muted-foreground">Última leitura: {new Date(cfg.last_sync_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              <div className={ok ? "text-success" : "text-primary"}>{cfg.last_status}</div>
            </div>
          )}
          {isMaster && (
            <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <Input placeholder="Link da planilha do novo mês" value={link} onChange={(e) => setLink(e.target.value)} />
              <Button type="submit" variant="outline" className="rounded-full" disabled={save.isPending || !link}>Trocar</Button>
            </form>
          )}
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr><th className="py-2">Empresa</th><th className="py-2">Aba na planilha</th></tr>
          </thead>
          <tbody className="divide-y">
            {companies.map((c) => (
              <tr key={c.id}>
                <td className="py-1.5 pr-3 font-medium">{c.name}</td>
                <td className="py-1.5"><Input className="h-8" defaultValue={c.sheet_tab ?? ""} placeholder="—" onBlur={(e) => e.target.value !== (c.sheet_tab ?? "") && setTab(c.id, e.target.value)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function GuestyForm({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["integration", companyId],
    queryFn: async () => {
      const { data } = await supabase.from("company_integrations").select("*").eq("company_id", companyId).maybeSingle();
      return data;
    },
  });
  const [f, setF] = useState({ guesty_client_id: "", guesty_client_secret: "" });
  useEffect(() => {
    if (data) setF({ guesty_client_id: data.guesty_client_id ?? "", guesty_client_secret: data.guesty_client_secret ?? "" });
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("company_integrations").upsert({ company_id: companyId, provider: "guesty", ...f, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Credenciais salvas"); qc.invalidateQueries({ queryKey: ["integration", companyId] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="space-y-1.5"><Label>Client ID</Label><Input value={f.guesty_client_id} onChange={(e) => setF({ ...f, guesty_client_id: e.target.value })} /></div>
      <div className="space-y-1.5"><Label>Client secret</Label><Input type="password" value={f.guesty_client_secret} onChange={(e) => setF({ ...f, guesty_client_secret: e.target.value })} /></div>
      <Button type="submit" className="w-full rounded-full" disabled={save.isPending}>Salvar credenciais</Button>
      <p className="text-xs text-muted-foreground">Na Guesty: Integrações → Developer tools → OAuth applications → criar aplicativo e copiar Client ID e Client secret.</p>
    </form>
  );
}

function ApartmentLinks({ companyId }: { companyId: string | null }) {
  const { data = [] } = useApartments();
  const list = companyId ? data.filter((a) => a.company_id === companyId) : data;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
        <tr><th className="px-5 py-2">Apartamento</th><th className="px-5 py-2">ID do anúncio na Guesty</th><th className="px-5 py-2">Link iCal (Airbnb, Booking…)</th><th className="px-5 py-2">Última leitura</th></tr>
      </thead>
      <tbody className="divide-y">
        {list.map((a) => <Row key={a.id} a={a} />)}
        {list.length === 0 && <tr><td colSpan={4} className="px-5 py-6 text-center text-muted-foreground">Nenhum apartamento.</td></tr>}
      </tbody>
    </table>
  );
}

function Row({ a }: { a: { id: string; name: string; ical_url: string | null; stays_listing_id: string | null; guesty_listing_id: string | null; last_sync_at: string | null; last_sync_status: string | null } }) {
  const qc = useQueryClient();
  const [guesty, setGuesty] = useState(a.guesty_listing_id ?? "");
  const [ical, setIcal] = useState(a.ical_url ?? "");
  async function save() {
    if (guesty === (a.guesty_listing_id ?? "") && ical === (a.ical_url ?? "")) return;
    const { error } = await supabase.rpc("client_update_apartment_sync", { _apt: a.id, _ical: ical, _stays: a.stays_listing_id ?? "", _guesty: guesty });
    if (error) toast.error(error.message);
    else { toast.success("Salvo"); qc.invalidateQueries({ queryKey: ["apartments"] }); }
  }
  const ok = a.last_sync_status?.startsWith("OK");
  return (
    <tr>
      <td className="px-5 py-2 font-medium">{a.name}</td>
      <td className="px-5 py-2"><Input className="w-48" value={guesty} onChange={(e) => setGuesty(e.target.value)} onBlur={save} /></td>
      <td className="px-5 py-2"><Input className="min-w-56" placeholder="https://…ics" value={ical} onChange={(e) => setIcal(e.target.value)} onBlur={save} /></td>
      <td className="px-5 py-2 text-xs">
        {a.last_sync_at ? (
          <>
            <div className="text-muted-foreground">{new Date(a.last_sync_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</div>
            <div className={ok ? "text-success" : "text-primary"}>{a.last_sync_status}</div>
          </>
        ) : "—"}
      </td>
    </tr>
  );
}
