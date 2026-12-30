import { locale } from "@/lib/i18n";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ArrowLeft, Camera, KeyRound, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import type { Database } from "@/modules/limpezas/integrations/supabase/types";
import { PageHeader } from "@/modules/limpezas/components/AppShell";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { fmtDate, uploadFile, useMe, useSignedUrl } from "@/modules/limpezas/lib/app";
import { stampImage } from "@/modules/limpezas/lib/stamp";
import { PriorityBadge, TICKET_STATUS, TICKET_STATUS_ONE, TicketStatusBadge, useTechnicians } from "@/modules/limpezas/lib/tickets";

export const Route = createFileRoute("/limpezas/_authenticated/chamados/$id")({
  head: () => ({
    meta: [
      { title: "Chamado — Anjo Host" },
      { name: "description", content: "Detalhes, fotos e andamento do chamado de manutenção ou serviço." },
      { property: "og:title", content: "Chamado — Anjo Host" },
      { property: "og:description", content: "Detalhes, fotos e andamento do chamado de manutenção ou serviço." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TicketPage,
});

type Patch = Database["public"]["Tables"]["maintenance_tickets"]["Update"];
type MediaRow = Database["public"]["Tables"]["maintenance_media"]["Row"];

function TicketPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const isSup = me?.role === "supervisor";
  const isTech = me?.role === "maintenance";
  const techs = useTechnicians(isSup);
  const [resolution, setResolution] = useState<string | null>(null);

  const { data: t, isLoading } = useQuery({
    queryKey: ["ticket", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("maintenance_tickets").select("*, apartments(*)").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });
  const { data: media = [] } = useQuery({
    queryKey: ["ticket-media", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("maintenance_media").select("*").eq("ticket_id", id).order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: Patch) => {
      const { error } = await supabase.from("maintenance_tickets").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ticket", id] });
      qc.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Chamado atualizado");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!t) return <p className="text-sm text-muted-foreground">Chamado não encontrado.</p>;
  const apt = t.apartments;
  const active = t.status === "aberto" || t.status === "em_andamento";
  const resText = resolution ?? t.resolution ?? "";

  return (
    <>
      <Link to="/limpezas/chamados" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Chamados
      </Link>
      <PageHeader eyebrow={apt?.name ?? "Chamado"} title={t.title}>
        <PriorityBadge priority={t.priority} />
        <TicketStatusBadge status={t.status} />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel space-y-3 p-5 lg:col-span-5">
          <span className="eyebrow">Apartamento</span>
          <div className="font-display text-xl font-bold">{apt?.name}</div>
          {(apt?.address || apt?.neighborhood) && (
            <div className="flex gap-1 text-sm"><MapPin className="mt-0.5 size-4 shrink-0" />{[apt?.address, apt?.neighborhood].filter(Boolean).join(" · ")}</div>
          )}
          {(isTech || isSup) && apt?.access_info && (
            <div className="rounded-xl bg-secondary p-3 text-sm"><KeyRound className="mr-1 inline size-4" /> {apt.access_info}</div>
          )}
          <div className="border-t pt-3">
            <span className="eyebrow">Problema</span>
            <p className="mt-1 whitespace-pre-wrap text-sm">{t.description || "Sem detalhes."}</p>
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>Aberto em {new Date(t.created_at).toLocaleDateString(locale())}</span>
            {t.due_date && <span>Prazo {fmtDate(t.due_date)}</span>}
            {t.completed_at && <span>Concluído em {new Date(t.completed_at).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>}
          </div>
          {isSup && (
            <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Prestador</span>
                <SelectSalvar className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm" valor={t.assigned_to ?? ""} avisar={false} onSalvar={(v) => update.mutateAsync({ assigned_to: v || null })}>
                  <option value="">Sem prestador</option>
                  {techs.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </SelectSalvar>
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-muted-foreground">Situação</span>
                <SelectSalvar className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm" valor={t.status} avisar={false} onSalvar={(v) => update.mutateAsync({ status: v, completed_at: v === "concluido" ? new Date().toISOString() : null })}>
                  {TICKET_STATUS.map((s) => <option key={s.k} value={s.k}>{TICKET_STATUS_ONE[s.k]}</option>)}
                </SelectSalvar>
              </label>
            </div>
          )}
        </section>

        <section className="space-y-6 lg:col-span-7">
          {(isTech || isSup) && active && (
            <div className="panel space-y-3 p-5">
              <span className="eyebrow">Atendimento</span>
              {t.status === "aberto" ? (
                <Button className="w-full rounded-full" onClick={() => update.mutate({ status: "em_andamento" })}>Iniciar atendimento</Button>
              ) : (
                <>
                  <Textarea rows={3} maxLength={2000} placeholder="O que foi feito (peças trocadas, observações)…" value={resText} onChange={(e) => setResolution(e.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="rounded-full" onClick={() => update.mutate({ resolution: resText || null })}>Salvar anotação</Button>
                    <Button className="ml-auto rounded-full" onClick={() => {
                      if (!resText.trim()) { toast.error("Descreva o que foi feito antes de concluir."); return; }
                      if (!media.some((m) => m.phase === "depois")) { toast.error("Envie pelo menos uma foto de depois."); return; }
                      update.mutate({ status: "concluido", resolution: resText.trim(), completed_at: new Date().toISOString() });
                    }}>Concluir chamado</Button>
                  </div>
                </>
              )}
            </div>
          )}
          {t.status === "concluido" && t.resolution && (
            <div className="panel p-5">
              <span className="eyebrow">O que foi feito</span>
              <p className="mt-1 whitespace-pre-wrap text-sm">{t.resolution}</p>
            </div>
          )}
          {(["antes", "depois"] as const).map((phase) => (
            <MediaBlock key={phase} ticketId={id} phase={phase} label={apt?.name ?? "Anjo Host"} media={media.filter((m) => m.phase === phase)} canAdd={t.status !== "cancelado"} myId={me?.user.id} isSup={isSup} />
          ))}
        </section>
      </div>
    </>
  );
}

function MediaBlock({ ticketId, phase, label, media, canAdd, myId, isSup }: { ticketId: string; phase: "antes" | "depois"; label: string; media: MediaRow[]; canAdd: boolean; myId: string | undefined; isSup: boolean }) {
  const qc = useQueryClient();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const raw of Array.from(files)) {
        const file = await stampImage(raw, `${label} · chamado ${phase}`);
        const path = await uploadFile(file, `tickets/${ticketId}/${phase}`);
        const { error } = await supabase.from("maintenance_media").insert({ ticket_id: ticketId, phase, path, media_type: file.type.startsWith("video") ? "video" : "image" });
        if (error) throw error;
      }
      qc.invalidateQueries({ queryKey: ["ticket-media", ticketId] });
      toast.success("Enviado");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }
  async function remove(m: MediaRow) {
    const { error } = await supabase.from("maintenance_media").delete().eq("id", m.id);
    if (error) { toast.error(error.message); return; }
    await supabase.storage.from("media").remove([m.path]);
    qc.invalidateQueries({ queryKey: ["ticket-media", ticketId] });
  }
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between">
        <span className="eyebrow">Fotos e vídeos — {phase}</span>
        {canAdd && (
          <>
            <input ref={ref} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
            <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => ref.current?.click()}>
              <Camera className="size-4" /> {busy ? "Enviando…" : "Adicionar"}
            </Button>
          </>
        )}
      </div>
      {media.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nada enviado ainda.</p>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {media.map((m) => <Thumb key={m.id} m={m} canDelete={isSup || m.uploaded_by === myId} onDelete={() => remove(m)} />)}
        </div>
      )}
    </div>
  );
}

function Thumb({ m, canDelete, onDelete }: { m: MediaRow; canDelete: boolean; onDelete: () => void }) {
  const { data: url } = useSignedUrl(m.path);
  const when = new Date(m.created_at).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-muted">
      {url && (m.media_type === "video" ? (
        <video src={url} controls className="h-full w-full object-cover" />
      ) : (
        <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" className="h-full w-full object-cover" /></a>
      ))}
      <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-md bg-foreground/70 px-1.5 py-0.5 text-[10px] font-semibold text-background">{when}</span>
      {canDelete && (
        <button onClick={onDelete} className="absolute right-1.5 top-1.5 hidden rounded-full bg-card/90 p-1.5 text-destructive group-hover:block" aria-label="Remover">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}
