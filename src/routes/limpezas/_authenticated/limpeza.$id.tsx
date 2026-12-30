import { locale } from "@/lib/i18n";
import { CampoSalvar, SelectSalvar, TextoSalvar, useSalvarDepois } from "@/components/CampoSalvar";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ArrowLeft, Camera, Check, KeyRound, Trash2, Video, Wifi } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import type { Database } from "@/modules/limpezas/integrations/supabase/types";
import { PageHeader, StatusBadge } from "@/modules/limpezas/components/AppShell";
import { ObservationsThread } from "@/modules/limpezas/components/ObservationsThread";
import { Button } from "@/modules/limpezas/components/ui/button";
import {
  SIZE_LABEL,
  brl,
  fmtDate,
  uploadFile,
  useMe,
  useSignedUrl,
  useTeam,
  type ChecklistItem,
} from "@/modules/limpezas/lib/app";
import { stampImage } from "@/modules/limpezas/lib/stamp";
import { DEFAULT_PERMS, useSettings } from "@/modules/limpezas/lib/settings";
import { useServerFn } from "@tanstack/react-start";
import { sendInvestorReport } from "@/modules/limpezas/lib/investor.functions";
import { EXTRA_LABEL, type Extras } from "@/modules/limpezas/lib/sheets";
import { CleaningAssigneeOptions } from "@/modules/limpezas/components/CleaningAssigneeOptions";

export const Route = createFileRoute("/limpezas/_authenticated/limpeza/$id")({
  head: () => ({
    meta: [
      { title: "Detalhe da limpeza — Anjo Host" },
      { name: "description", content: "Checklist, fotos e vídeos de antes e depois da limpeza." },
      { property: "og:title", content: "Detalhe da limpeza — Anjo Host" },
      { property: "og:description", content: "Checklist, fotos e vídeos de antes e depois da limpeza." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CleaningPage,
});

type CleaningPatch = Database["public"]["Tables"]["cleanings"]["Update"];

function CleaningPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: team = [] } = useTeam();
  const isSup = me?.role === "supervisor";
  const canAssign = isSup || me?.role === "operator";
  const preview = !!me?.preview;
  const { data: settings } = useSettings();
  const sendReport = useServerFn(sendInvestorReport);
  const perms = settings?.perms ?? DEFAULT_PERMS;

  const { data: c, isLoading } = useQuery({
    queryKey: ["cleaning", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cleanings")
        .select("*, apartments(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: media = [] } = useQuery({
    queryKey: ["media", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cleaning_media")
        .select("*")
        .eq("cleaning_id", id)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: CleaningPatch) => {
      const { error } = "cleaner_id" in patch
        ? await supabase.rpc("assign_company_cleaning", { _cleaning: id, ...(patch.cleaner_id ? { _cleaner: patch.cleaner_id } : {}) })
        : await supabase.from("cleanings").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cleaning", id] });
      qc.invalidateQueries({ queryKey: ["cleanings"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isLoading || !c) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  const canWork = isSup || c.cleaner_id === me?.user.id;
  const checklist = (c.checklist as ChecklistItem[]) ?? [];
  const doneCount = checklist.filter((x) => x.done).length;
  const apt = c.apartments;

  function toggle(i: number) {
    if (!canWork) return;
    if (preview) { toast.info("Modo visualização: nada é salvo."); return; }
    const next = checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x));
    const patch: CleaningPatch = { checklist: next };
    if (c!.status === "agendada") patch.status = "em_andamento";
    update.mutate(patch);
  }

  return (
    <>
      <Link to="/limpezas/painel" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" /> Voltar
      </Link>
      <PageHeader eyebrow={`${fmtDate(c.scheduled_date)} · ${c.scheduled_time?.slice(0, 5) ?? ""} · ${c.cleaning_type}`} title={apt?.name ?? "Limpeza"}>
        <StatusBadge status={c.status} />
        {canWork && c.status !== "concluida" && (
          <Button
            className="rounded-full"
            onClick={() => {
              if (preview) { toast.info("Modo visualização: nada é salvo."); return; }
              const hasAfter = media.some((m) => m.phase === "depois");
              if (!hasAfter && !isSup && perms.require_after_photo) {
                toast.error("Envie ao menos uma foto de depois.");
                return;
              }
              update.mutate(
                { status: "concluida", completed_at: new Date().toISOString() },
                {
                  onSuccess: () => {
                    if (!/check-?out/i.test(c.cleaning_type)) return;
                    sendReport({ data: { cleaningId: id } })
                      .then((r) => {
                        if (r.ok) toast.success("Relatório enviado ao Painel Investidor");
                        else if (!r.skipped) toast.error(`Painel Investidor: ${r.error}`);
                      })
                      .catch(() => toast.error("Falha ao enviar ao Painel Investidor"));
                  },
                },
              );
              toast.success("Limpeza concluída!");
            }}
          >
            <Check className="size-4" /> Concluir limpeza
          </Button>
        )}
        {isSup && c.status === "solicitada" && (
          <Button className="rounded-full" onClick={() => { update.mutate({ status: "agendada" }); toast.success("Faxina aprovada"); }}>
            Aprovar solicitação
          </Button>
        )}
        {isSup && c.status !== "cancelada" && c.status !== "concluida" && (
          <Button variant="outline" className="rounded-full" onClick={() => update.mutate({ status: "cancelada" })}>
            Cancelar
          </Button>
        )}
        {isSup && c.status === "concluida" && (
          <Button variant="outline" className="rounded-full" onClick={() => update.mutate({ status: "em_andamento", completed_at: null })}>
            Reabrir
          </Button>
        )}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="panel p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="eyebrow">Checklist</span>
            <span className="text-sm font-semibold">{doneCount}/{checklist.length}</span>
          </div>
          <div className="mb-4 h-2 overflow-hidden rounded-full bg-blush">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${checklist.length ? (doneCount / checklist.length) * 100 : 0}%` }} />
          </div>
          <div className="space-y-2">
            {checklist.map((item, i) => (
              <button
                key={i}
                onClick={() => toggle(i)}
                disabled={!canWork}
                className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  item.done ? "border-primary/40 bg-secondary" : "bg-card hover:bg-accent/50"
                }`}
              >
                <span className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${item.done ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                  {item.done && <Check className="size-4" />}
                </span>
                <span className={`text-sm font-medium ${item.done ? "text-muted-foreground line-through" : ""}`}>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="space-y-6 lg:col-span-7">
          <section className="panel p-5">
            <span className="eyebrow">Antes e depois</span>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {(["antes", "depois"] as const).map((phase) => (
                <MediaColumn
                  key={phase}
                  phase={phase}
                  cleaningId={id}
                  items={media.filter((m) => m.phase === phase)}
                  canUpload={canWork}
                  userId={me?.user.id}
                  allowVideo={isSup || perms.allow_video}
                  preview={preview}
                  aptName={apt?.name}
                />
              ))}
            </div>
          </section>

          <section className="panel p-5">
            <span className="eyebrow">Apartamento</span>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Info label="Endereço" value={[apt?.address, apt?.neighborhood].filter(Boolean).join(" · ") || "—"} />
              <Info label="Tamanho" value={apt ? `${SIZE_LABEL[apt.size]} · ${apt.bathrooms} banh.` : "—"} />
              {(isSup || perms.show_access) && <>
                <Info label="Acesso" value={apt?.access_info || "—"} icon={<KeyRound className="size-3.5" />} />
                <Info label="Wi-Fi" value={apt?.wifi || "—"} icon={<Wifi className="size-3.5" />} />
              </>}
              {me?.role === "cleaner" && perms.show_pay && <Info label="Você recebe" value={brl(c.cleaner_pay)} />}
            </div>
            {apt?.notes && (isSup || perms.show_apt_notes) && <p className="mt-3 rounded-xl bg-secondary p-3 text-sm">{apt.notes}</p>}
            {canAssign && (
              <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Responsável pela limpeza</p>
                  <SelectSalvar
                    className="h-9 w-full rounded-md border border-input bg-card px-2 text-sm"
                    title="Responsável pela limpeza"
                    valor={c.cleaner_id ?? ""}
                    disabled={c.status === "cancelada" || c.status === "concluida"}
                    onSalvar={(v) => update.mutateAsync({ cleaner_id: v || null })}
                  >
                    <option value="">Sem responsável</option>
                    <CleaningAssigneeOptions team={team} companyId={apt?.company_id} keepId={c.cleaner_id} isMaster={!!me?.isMaster && !preview} />
                  </SelectSalvar>
                </div>
                {me?.isMaster && <Info label="Preço" value={brl(c.price)} />}
                {me?.isMaster &&
                  Object.entries((c.extras ?? {}) as Extras).map(([k, v]) => (
                    <Info key={k} label={EXTRA_LABEL[k as keyof Extras] ?? k} value={brl(v)} />
                  ))}
              </div>
            )}
          </section>

          <section className="panel p-5">
            <span className="eyebrow">Observações da limpeza</span>
            <div className="mt-3">
              <ObservationsThread cleaningId={id} apartmentId={c.apartment_id} />
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-background p-3">
      <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{icon}{label}</p>
      <p className="mt-0.5 text-sm font-semibold">{value}</p>
    </div>
  );
}

type MediaRow = { id: string; path: string; media_type: string; uploaded_by: string | null; created_at?: string };

function MediaColumn({
  phase,
  cleaningId,
  items,
  canUpload,
  userId,
  allowVideo = true,
  preview = false,
  aptName,
}: {
  phase: "antes" | "depois";
  cleaningId: string;
  items: MediaRow[];
  canUpload: boolean;
  userId: string | undefined;
  allowVideo?: boolean;
  preview?: boolean;
  aptName?: string;
}) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onFiles(files: FileList | null) {
    if (!files?.length || !userId) return;
    setBusy(true);
    try {
      for (const raw of Array.from(files)) {
        const f = await stampImage(raw, `${aptName ?? "Anjo Host"} · ${phase}`);
        const path = await uploadFile(f, `cleanings/${cleaningId}/${phase}`);
        const { error } = await supabase.from("cleaning_media").insert({
          cleaning_id: cleaningId,
          phase,
          media_type: f.type.startsWith("video") ? "video" : "foto",
          path,
          uploaded_by: userId,
        });
        if (error) throw error;
      }
      qc.invalidateQueries({ queryKey: ["media", cleaningId] });
      toast.success("Enviado!");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(m: MediaRow) {
    await supabase.from("cleaning_media").delete().eq("id", m.id);
    await supabase.storage.from("media").remove([m.path]);
    qc.invalidateQueries({ queryKey: ["media", cleaningId] });
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-lg font-bold capitalize">{phase}</h3>
        <span className="text-xs text-muted-foreground">{items.length} arquivos</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map((m) => (
          <MediaThumb key={m.id} m={m} canDelete={canUpload && !preview} onDelete={() => remove(m)} />
        ))}
        {canUpload && (
          <button
            onClick={() => (preview ? toast.info("Modo visualização: nada é salvo.") : input.current?.click())}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-muted-foreground hover:border-primary hover:text-primary"
          >
            <span className="flex gap-1"><Camera className="size-5" />{allowVideo && <Video className="size-5" />}</span>
            <span className="text-xs font-medium">{busy ? "Enviando…" : allowVideo ? "Foto ou vídeo" : "Foto"}</span>
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={allowVideo ? "image/*,video/*" : "image/*"}
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />
    </div>
  );
}

function MediaThumb({ m, canDelete, onDelete }: { m: MediaRow; canDelete: boolean; onDelete: () => void }) {
  const { data: url } = useSignedUrl(m.path);
  const when = m.created_at
    ? new Date(m.created_at).toLocaleString(locale(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-muted">
      {url &&
        (m.media_type === "video" ? (
          <video src={url} controls className="h-full w-full object-cover" />
        ) : (
          <a href={url} target="_blank" rel="noreferrer">
            <img src={url} alt="" className="h-full w-full object-cover" />
          </a>
        ))}
      {when && (
        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-md bg-foreground/70 px-1.5 py-0.5 text-[10px] font-semibold text-background">
          {when}
        </span>
      )}
      {canDelete && (
        <button
          onClick={onDelete}
          className="absolute right-1.5 top-1.5 hidden rounded-full bg-card/90 p-1.5 text-destructive group-hover:block"
          aria-label="Remover"
        >
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}
