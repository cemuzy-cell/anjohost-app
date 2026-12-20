import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  CornerDownRight,
  DoorOpen,
  Hand,
  HardHat,
  Pencil,
  Phone,
  Home,
  PlayCircle,
  RotateCcw,
  Store,
  Ticket,
  Trash2,
  UserRound,
} from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import type { Database } from "@/modules/operacao/integrations/supabase/types";
import { demandQuery, meQuery, nameOf, teamQuery } from "@/modules/operacao/lib/data";
import {
  ACCESS_HINT,
  ACCESS_LABEL,
  CATEGORY_LABEL,
  OUTCOME_LABEL,
  STATUS_LABEL,
  finalizeOutcomes,
  hasAccessFields,
  hasProviderFields,
  hasPhotos,
  hasWhatsAppCopy,
  photoLink,
  isManager,
  isValidPhone,
  outcomeTargetCategory,
  type DemandOutcome,
  type DemandStatus,
} from "@/modules/operacao/lib/constants";
import { demandWhatsAppText } from "@/modules/operacao/lib/whatsapp-text";
import { demandPhotosQuery } from "@/modules/operacao/lib/photos";
import { DemandPhotoGallery } from "@/modules/operacao/components/demand-photos";
import { GuestPhone } from "@/modules/operacao/components/guest-phone";
import { canEditDemand } from "@/modules/operacao/lib/demand-edit";
import { cn } from "@/modules/operacao/lib/utils";
import { formatRio } from "@/modules/operacao/lib/checkin-rules";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import { ProviderPicker } from "@/modules/operacao/components/provider-picker";
import { AiTextField, aiContext } from "@/modules/operacao/components/ai-text-field";
import { CategoryTag, PriorityBadge, ShiftBadge, StatusBadge } from "@/modules/operacao/components/badges";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/operacao/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";

type DemandPatch = Database["public"]["Tables"]["demands"]["Update"];

export const Route = createFileRoute("/operacao/_authenticated/demandas/$id")({
  head: () => ({ meta: [{ title: "Demanda · Operação Dia e Noite" }] }),
  component: DemandDetail,
});

function DemandDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const { data, isLoading } = useQuery(demandQuery(id));
  const { data: photos = [] } = useQuery(demandPhotosQuery(id));
  const [note, setNote] = useState("");
  const [dialog, setDialog] = useState<null | "pendente" | "finalizar">(null);
  const [dialogText, setDialogText] = useState("");
  const [outcome, setOutcome] = useState<DemandOutcome>("atendida");
  const [editProvider, setEditProvider] = useState(false);
  const linkedIds = [data?.demand?.origin_id, data?.demand?.forwarded_to].filter((x): x is string => !!x);
  const { data: linked = [] } = useQuery({
    queryKey: ["demands", "linked", ...linkedIds],
    enabled: linkedIds.length > 0,
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("demands").select("id, code, title").in("id", linkedIds);
      if (error) throw error;
      return rows ?? [];
    },
  });

  const act = useMutation({
    mutationFn: async ({ patch, note, status }: { patch?: DemandPatch; note?: string; status?: DemandStatus }) => {
      if (patch) {
        const { error } = await supabase.from("demands").update(patch).eq("id", id);
        if (error) throw error;
      }
      if (note) {
        const { error } = await supabase
          .from("demand_updates")
          .insert({ demand_id: id, note, status: status ?? null });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["demands"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("demands").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["demands"] });
      toast.success("Demanda excluída");
      navigate({ to: "/operacao/demandas" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <Empty text="Carregando…" />;
  const d = data?.demand;
  if (!d) return <Empty text="Demanda não encontrada." />;

  const manager = isManager(me?.role);
  const mine = d.assigned_to === me?.id;
  const canAct = manager || mine || d.created_by === me?.id || !d.assigned_to;
  const done = d.status === "finalizada";
  const originDemand = d.origin_id ? linked.find((l) => l.id === d.origin_id) : undefined;
  const forwardedTo = d.forwarded_to ? linked.find((l) => l.id === d.forwarded_to) : undefined;
  const demandCtx = aiContext([
    ["Demanda", `#${d.code} ${d.title}`],
    ["Categoria", CATEGORY_LABEL[d.category]],
    ["Tipo", d.subcategory],
    ["Status", STATUS_LABEL[d.status]],
    ["Local", d.property],
    ["Hóspede", d.guest_name],
    ["Acesso", d.access_mode ? ACCESS_LABEL[d.access_mode] : null],
    ["Prestador", [d.provider_name, d.provider_company].filter(Boolean).join(" — ")],
    ["Descrição", d.description],
    ["Motivo da pendência", d.pending_reason],
    [
      "Histórico recente",
      data!.updates
        .slice(0, 8)
        .map((u) => `- ${format(new Date(u.created_at), "dd/MM HH:mm")}: ${u.note}`)
        .join("\n"),
    ],
  ]);

  function submitDialog() {
    const text = dialogText.trim();
    if (text.length < 3) { toast.error("Descreva com pelo menos 3 letras"); return; }
    if (dialog === "pendente") {
      act.mutate(
        { patch: { status: "pendente", pending_reason: text }, note: `Movida para pendente: ${text}`, status: "pendente" },
        { onSuccess: () => toast.success("Movida para pendentes") },
      );
    } else if (dialog === "finalizar") {
      const target = outcomeTargetCategory(outcome);
      if (target && outcome !== "atendida") {
        setDialog(null);
        setDialogText("");
        navigate({
          to: "/operacao/demandas/nova",
          search: { origem: id, desfecho: outcome, categoria: target, resultado: text },
        });
        return;
      }
      act.mutate(
        {
          patch: {
            status: "finalizada",
            outcome: "atendida",
            result: text,
            finalized_at: new Date().toISOString(),
            finalized_by: me?.id ?? null,
            pending_reason: null,
          },
          note: `${OUTCOME_LABEL.atendida}: ${text}`,
          status: "finalizada",
        },
        { onSuccess: () => toast.success("Demanda finalizada") },
      );
    }
    setDialog(null);
    setDialogText("");
  }

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <Link to="/operacao/demandas" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Demandas
      </Link>

      <div className="rounded-2xl border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="font-mono text-sm text-muted-foreground">#{d.code}</div>
            <h1 className="mt-1 text-2xl font-bold md:text-3xl">{d.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={d.status} />
              <PriorityBadge priority={d.priority} />
              <ShiftBadge shift={d.shift} />
              <CategoryTag category={d.category} subcategory={d.subcategory} />
            </div>
          </div>
          <div className="flex items-center gap-1">
          {canEditDemand(d.status) ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/operacao/demandas/nova" search={{ editar: d.id }}>
                <Pencil /> Alterar
              </Link>
            </Button>
          ) : null}
          {me?.role === "master" ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Excluir"
              onClick={() => confirm("Excluir esta demanda?") && remove.mutate()}
            >
              <Trash2 className="text-destructive" />
            </Button>
          ) : null}
          </div>
        </div>

        {d.description ? <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed">{d.description}</p> : null}

        <dl className="mt-6 grid gap-4 border-t pt-5 text-sm sm:grid-cols-2 md:grid-cols-4">
          <Info icon={d.store ? Store : Home} label={d.store ? "Local" : "Imóvel"} value={d.property || "—"} />
          {d.store ? null : (
            <>
              <div>
                <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                  <UserRound className="size-3.5" /> Hóspede
                </dt>
                <dd className="mt-1 font-medium">{d.guest_name || "—"}</dd>
                <GuestPhone phone={d.guest_phone} className="mt-1 text-xs" />
              </div>
              <Info icon={Ticket} label="Reserva" value={d.reservation_code || "—"} />
            </>
          )}
          {(hasAccessFields(d.category) && !d.store) || d.access_mode ? (
            <Info
              icon={DoorOpen}
              label="Acesso ao imóvel"
              value={
                d.access_mode
                  ? d.access_mode === "hora_marcada" && d.access_at
                    ? `${ACCESS_LABEL[d.access_mode]} · ${formatRio(d.access_at)}`
                    : `${ACCESS_LABEL[d.access_mode]} — ${ACCESS_HINT[d.access_mode]}`
                  : "Não informado"
              }
            />
          ) : null}
          <Info icon={Clock} label="Aberta em" value={format(new Date(d.created_at), "dd/MM HH:mm")} />
          <Info icon={UserRound} label="Registrada por" value={nameOf(team, d.created_by)} />
          <div className="sm:col-span-2 md:col-span-3">
            <dt className="text-xs text-muted-foreground">Responsável</dt>
            <dd className="mt-1">
              {manager && !done ? (
                <Select
                  value={d.assigned_to ?? "none"}
                  onValueChange={(v) =>
                    act.mutate({
                      patch: {
                        assigned_to: v === "none" ? null : v,
                        status: v !== "none" && d.status === "aberta" ? "em_andamento" : d.status,
                      },
                      note: v === "none" ? "Responsável removido" : `Atribuída a ${nameOf(team, v)}`,
                    })
                  }
                >
                  <SelectTrigger className="max-w-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem responsável</SelectItem>
                    {team
                      .filter((t) => t.role)
                      .map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.full_name || t.email}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="font-medium">{nameOf(team, d.assigned_to)}</span>
              )}
            </dd>
          </div>
        </dl>

        {originDemand ? (
          <Link
            to="/operacao/demandas/$id"
            params={{ id: originDemand.id }}
            className="mt-5 flex items-center gap-1.5 rounded-xl border bg-muted/40 p-3 text-sm hover:border-primary/40"
          >
            <CornerDownRight className="size-4 text-primary" />
            Repassada da demanda <span className="font-mono text-primary">#{originDemand.code}</span>
            <span className="truncate text-muted-foreground">{originDemand.title}</span>
          </Link>
        ) : null}

        {hasProviderFields(d.category) || d.provider_name || d.provider_company || d.provider_phone ? (
          <ProviderBox
            key={`${d.provider_id ?? ""}-${editProvider}`}
            demand={d}
            editable={canAct}
            editing={editProvider}
            onEdit={setEditProvider}
            saving={act.isPending}
            onSave={(v) =>
              act.mutate(
                { patch: v, note: `Atendimento especializado: ${[v.provider_name, v.provider_company, v.provider_phone].filter(Boolean).join(" · ") || "removido"}` },
                { onSuccess: () => { setEditProvider(false); toast.success("Atendimento especializado salvo"); } },
              )
            }
          />
        ) : null}

        {hasPhotos(d.category) || photos.length ? (
          <DemandPhotoGallery
            demandId={d.id}
            canAdd={!!me?.role}
            canRemove={(by) => manager || by === me?.id}
          />
        ) : null}


        {d.status === "pendente" && d.pending_reason ? (
          <div className="mt-5 rounded-xl border border-status-pending/30 bg-status-pending/10 p-4 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-status-pending">Motivo da pendência</div>
            <p className="mt-1">{d.pending_reason}</p>
          </div>
        ) : null}

        {done ? (
          <div className="mt-5 rounded-xl border border-status-done/30 bg-status-done/10 p-4 text-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-status-done">
              Resultado final{d.outcome ? ` · ${OUTCOME_LABEL[d.outcome]}` : ""}
            </div>
            <p className="mt-1 whitespace-pre-wrap">{d.result}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {nameOf(team, d.finalized_by)} ·{" "}
              {d.finalized_at ? format(new Date(d.finalized_at), "dd/MM/yyyy HH:mm") : ""}
            </p>
            {forwardedTo ? (
              <Link
                to="/operacao/demandas/$id"
                params={{ id: forwardedTo.id }}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                <CornerDownRight className="size-4" /> Continua na demanda #{forwardedTo.code} · {forwardedTo.title}
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-2">
          {!done && !d.assigned_to ? (
            <Button
              variant="soft"
              onClick={() =>
                act.mutate(
                  { patch: { assigned_to: me?.id ?? null, status: "em_andamento" }, note: "Assumiu a demanda", status: "em_andamento" },
                  { onSuccess: () => toast.success("Demanda assumida") },
                )
              }
            >
              <Hand /> Assumir
            </Button>
          ) : null}
          {canAct && (d.status === "aberta" || d.status === "pendente") && d.assigned_to ? (
            <Button
              variant="outline"
              onClick={() =>
                act.mutate({ patch: { status: "em_andamento" }, note: "Atendimento iniciado/retomado", status: "em_andamento" })
              }
            >
              <PlayCircle /> {d.status === "pendente" ? "Retomar" : "Iniciar atendimento"}
            </Button>
          ) : null}
          {canAct && !done && d.status !== "pendente" ? (
            <Button variant="outline" onClick={() => setDialog("pendente")}>
              <Clock /> Mover para pendente
            </Button>
          ) : null}
          {canAct && !done ? (
            <Button variant="brand" onClick={() => { setOutcome("atendida"); setDialog("finalizar"); }}>
              <CheckCircle2 /> Finalizar
            </Button>
          ) : null}
          {manager && done ? (
            <Button
              variant="outline"
              onClick={() =>
                act.mutate({
                  patch: { status: "em_andamento", finalized_at: null, finalized_by: null, outcome: null },
                  note: "Demanda reaberta",
                  status: "em_andamento",
                })
              }
            >
              <RotateCcw /> Reabrir
            </Button>
          ) : null}
          {hasWhatsAppCopy(d.category) ? (
            <Button
              variant="outline"
              className="sm:ml-auto"
              onClick={() => copyText(demandWhatsAppText(d, photos.map((p) => photoLink(p.id))))}
            >
              <Copy /> Copiar para WhatsApp{photos.length ? ` (com ${photos.length} foto${photos.length > 1 ? "s" : ""})` : ""}
            </Button>
          ) : null}
        </div>
      </div>

      <section className="mt-6 rounded-2xl border bg-card p-6">
        <h2 className="text-lg font-semibold">Histórico</h2>
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const n = note.trim();
            if (!n) return;
            if (n.length > 2000) { toast.error("Máximo de 2000 caracteres"); return; }
            act.mutate({ note: n }, { onSuccess: () => setNote("") });
          }}
        >
          <AiTextField
            field="note"
            value={note}
            onValueChange={setNote}
            context={() => demandCtx}
            placeholder="Adicionar atualização…"
            rows={2}
            maxLength={2000}
            wrapperClassName="flex-1"
          />
          <Button type="submit" variant="secondary" disabled={!note.trim() || act.isPending}>
            Registrar
          </Button>
        </form>
        <ol className="mt-6 space-y-4 border-l pl-5">
          {data.updates.map((u) => (
            <li key={u.id} className="relative">
              <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-primary" />
              <div className="text-xs text-muted-foreground">
                {nameOf(team, u.user_id)} · {format(new Date(u.created_at), "dd/MM HH:mm", { locale: ptBR })}
                {u.status ? ` · ${STATUS_LABEL[u.status]}` : ""}
              </div>
              <p className="mt-0.5 whitespace-pre-wrap text-sm">{u.note}</p>
            </li>
          ))}
          {data.updates.length === 0 ? (
            <li className="text-sm text-muted-foreground">Sem atualizações ainda.</li>
          ) : null}
        </ol>
      </section>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "finalizar" ? "Finalizar demanda" : "Mover para pendente"}</DialogTitle>
            <DialogDescription>
              {dialog === "finalizar"
                ? outcome === "atendida"
                  ? "Descreva o resultado final — o que foi feito e como ficou."
                  : `Descreva o que foi feito. Em seguida você abre a nova demanda de ${CATEGORY_LABEL[outcomeTargetCategory(outcome) ?? "manutencao"]}.`
                : "Explique o que está faltando para concluir."}
            </DialogDescription>
          </DialogHeader>
          {dialog === "finalizar" ? (
            <div className="grid gap-2" role="radiogroup" aria-label="Como foi finalizada">
              {finalizeOutcomes(d.category).map((o) => (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={outcome === o}
                  onClick={() => setOutcome(o)}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-3 text-left text-sm font-medium transition-colors",
                    outcome === o ? "border-primary bg-primary/10" : "hover:border-primary/40",
                  )}
                >
                  <span
                    className={cn(
                      "size-4 shrink-0 rounded-full border-2",
                      outcome === o ? "border-primary bg-primary" : "border-muted-foreground/40",
                    )}
                  />
                  {OUTCOME_LABEL[o]}
                </button>
              ))}
            </div>
          ) : null}
          {dialog ? (
            <AiTextField
              key={dialog}
              field={dialog === "finalizar" ? "result" : "pending"}
              value={dialogText}
              onValueChange={setDialogText}
              context={() =>
                `${demandCtx}${dialog === "finalizar" ? `\nComo foi finalizada: ${OUTCOME_LABEL[outcome]}` : ""}`
              }
              rows={4}
              maxLength={2000}
              autoFocus
            />
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button variant="brand" onClick={submitDialog}>
              {dialog === "finalizar" && outcome !== "atendida" ? "Continuar e abrir nova demanda" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    if (!ok) { toast.error("Não foi possível copiar"); return; }
  }
  toast.success("Texto copiado — é só colar no WhatsApp");
}

function Info({ icon: Icon, label, value }: { icon: typeof Home; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}

type ProviderPatch = {
  provider_id: string | null;
  provider_name: string | null;
  provider_company: string | null;
  provider_phone: string | null;
};

function ProviderBox({
  demand,
  editable,
  editing,
  onEdit,
  onSave,
  saving,
}: {
  demand: ProviderPatch & { subcategory: string | null };
  editable: boolean;
  editing: boolean;
  onEdit: (v: boolean) => void;
  onSave: (v: ProviderPatch) => void;
  saving: boolean;
}) {
  const [pickedId, setPickedId] = useState<string | null>(demand.provider_id);
  const [form, setForm] = useState({
    name: demand.provider_name ?? "",
    company: demand.provider_company ?? "",
    phone: demand.provider_phone ?? "",
  });
  const empty = !demand.provider_name && !demand.provider_company && !demand.provider_phone;
  const phoneDigits = (demand.provider_phone ?? "").replace(/\D/g, "");
  return (
    <div className="mt-5 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
          <HardHat className="size-4" /> Atendimento especializado
        </div>
        {editable && !editing ? (
          <Button variant="ghost" size="sm" onClick={() => onEdit(true)}>
            <Pencil /> {empty ? "Cadastrar" : "Editar"}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <form
          className="mt-3 grid gap-3 md:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = (s: string, max: number) => s.trim().slice(0, max) || null;
            const v = {
              provider_id: pickedId,
              provider_name: clean(form.name, 200),
              provider_company: clean(form.company, 200),
              provider_phone: clean(form.phone, 30),
            };
            if (!isValidPhone(v.provider_phone ?? "")) { toast.error("Celular inválido — use DDD + número"); return; }
            onSave(v);
          }}
        >
          <div className="md:col-span-3">
            <ProviderPicker
              selectedId={pickedId}
              specialty={demand.subcategory}
              onPick={(p) => {
                setPickedId(p?.id ?? null);
                setForm({ name: p?.name ?? "", company: p?.company ?? "", phone: p?.phone ?? "" });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv_name">Nome</Label>
            <Input id="pv_name" value={form.name} readOnly={!!pickedId} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv_company">Empresa</Label>
            <Input id="pv_company" value={form.company} readOnly={!!pickedId} onChange={(e) => setForm({ ...form, company: e.target.value })} maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv_phone">Celular</Label>
            <Input id="pv_phone" type="tel" inputMode="tel" value={form.phone} readOnly={!!pickedId} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={30} placeholder="(21) 99999-9999" />
          </div>
          <div className="flex justify-end gap-2 md:col-span-3">
            <Button type="button" variant="ghost" onClick={() => onEdit(false)}>Cancelar</Button>
            <Button type="submit" variant="brand" disabled={saving}>Salvar</Button>
          </div>
        </form>
      ) : empty ? (
        <p className="mt-2 text-sm text-muted-foreground">Nenhum profissional cadastrado ainda.</p>
      ) : (
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted-foreground">Nome</dt>
            <dd className="mt-0.5 font-medium">{demand.provider_name || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Empresa</dt>
            <dd className="mt-0.5 font-medium">{demand.provider_company || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Celular</dt>
            <dd className="mt-0.5 font-medium">
              {demand.provider_phone ? (
                <a href={`tel:${phoneDigits}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Phone className="size-3.5" /> {demand.provider_phone}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}
