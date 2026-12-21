import { locale } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MapPin, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { registerPunch } from "@/modules/rh/lib/punch.functions";
import { CameraCapture } from "@/modules/rh/components/CameraCapture";
import { Button } from "@/modules/rh/components/ui/button";
import { useMe, ENTRY_LABELS } from "@/modules/rh/hooks/use-me";

export const Route = createFileRoute("/rh/_authenticated/painel")({
  head: () => ({ meta: [{ title: "Bater ponto — Anjo Host ERP" }, { name: "description", content: "Registre seu ponto." }] }),
  component: Painel,
});

const ORDER = ["entrada", "saida_intervalo", "volta_intervalo", "saida"] as const;

function Painel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const punch = useServerFn(registerPunch);
  const [now, setNow] = useState(new Date());
  const [type, setType] = useState<(typeof ORDER)[number]>("entrada");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locId, setLocId] = useState("");
  const locs = useQuery({ queryKey: ["locais"], queryFn: async () => (await supabase.from("work_locations").select("id, name, address").order("name")).data ?? [] });
  const [result, setResult] = useState<{ status: string; note: string | null } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) return setGeoErr("Seu aparelho não suporta localização.");
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGeoErr(null);
      },
      () => setGeoErr("Permita o acesso à localização para bater o ponto."),
      { enableHighAccuracy: true },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const today = useQuery({
    queryKey: ["today", me?.id],
    enabled: !!me,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("time_entries")
        .select("id, entry_type, created_at, status")
        .eq("user_id", me!.id)
        .gte("created_at", start.toISOString())
        .order("created_at");
      return data ?? [];
    },
  });

  useEffect(() => {
    const n = today.data?.length ?? 0;
    setType(ORDER[Math.min(n, 3)] ?? "entrada");
  }, [today.data]);

  async function onCapture(photo: string) {
    if (!locId) { toast.error("Escolha o local de trabalho."); return; }
    if (!coords) { toast.error("Aguardando localização..."); return; }
    setBusy(true);
    setResult(null);
    try {
      const r = await punch({ data: { entryType: type, latitude: coords.lat, longitude: coords.lng, locationId: locId, photo } });
      setResult({ status: r.status, note: r.note });
      toast.success(r.status === "aprovado" ? "Ponto registrado!" : "Ponto enviado para aprovação");
      qc.invalidateQueries({ queryKey: ["today"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao registrar");
    } finally {
      setBusy(false);
    }
  }

  const needsFace = me && !me.profile?.face_photo_path;

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-sm text-muted-foreground">Olá, {me?.profile?.full_name || me?.email}</p>
      <h1 className="text-5xl font-semibold tabular-nums">{now.toLocaleTimeString(locale())}</h1>
      <p className="text-muted-foreground capitalize">{now.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}</p>

      {needsFace ? (
        <div className="mt-8 rounded-xl border border-primary/40 bg-accent p-6">
          <h2 className="font-semibold">Cadastre seu rosto primeiro</h2>
          <p className="text-sm text-muted-foreground">Precisamos de uma foto de referência para reconhecer você.</p>
          <Button asChild className="mt-4"><Link to="/rh/cadastro-facial">Fazer cadastro facial</Link></Button>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {ORDER.map((o) => (
                <button
                  key={o}
                  onClick={() => setType(o)}
                  className={`rounded-lg border px-3 py-3 text-sm font-medium transition ${type === o ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50"}`}
                >
                  {ENTRY_LABELS[o]}
                </button>
              ))}
            </div>
            <select className="h-10 w-full rounded-lg border bg-card px-3 text-sm" value={locId} onChange={(e) => setLocId(e.target.value)}>
              <option value="">Escolha o local de trabalho...</option>
              {(locs.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}{l.address ? ` — ${l.address}` : ""}</option>)}
            </select>
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <MapPin className="h-4 w-4 text-primary" />
              {geoErr ?? (coords ? "Localização obtida" : "Obtendo localização...")}
            </div>
            <CameraCapture onCapture={onCapture} disabled={busy || !coords || !locId} label={busy ? "Verificando..." : `Registrar ${ENTRY_LABELS[type]}`} />
            {result && (
              <div className={`flex gap-3 rounded-lg p-4 text-sm ${result.status === "aprovado" ? "bg-success/15" : "bg-warning/20"}`}>
                {result.status === "aprovado" ? <CheckCircle2 className="h-5 w-5 text-success" /> : <AlertTriangle className="h-5 w-5 text-warning" />}
                <div>
                  <p className="font-medium">{result.status === "aprovado" ? "Aprovado automaticamente" : "Pendente de aprovação do gestor"}</p>
                  {result.note && <p className="text-muted-foreground">{result.note}</p>}
                </div>
              </div>
            )}
          </div>
          <div className="rounded-xl border bg-card p-6">
            <h2 className="font-semibold">Registros de hoje</h2>
            <ul className="mt-4 space-y-3">
              {(today.data ?? []).length === 0 && <li className="text-sm text-muted-foreground">Nenhum registro ainda.</li>}
              {today.data?.map((e) => (
                <li key={e.id} className="flex items-center justify-between border-b pb-3 last:border-0">
                  <span>{ENTRY_LABELS[e.entry_type] ?? e.entry_type}</span>
                  <span className="flex items-center gap-3">
                    <StatusBadge status={e.status} />
                    <span className="tabular-nums font-medium">{new Date(e.created_at).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const cls = status === "aprovado" ? "bg-success/15 text-success" : status === "rejeitado" ? "bg-destructive/15 text-destructive" : "bg-warning/25 text-foreground";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${cls}`}>{status}</span>;
}
