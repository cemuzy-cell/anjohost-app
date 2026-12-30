import { useMemo, useState } from "react";
import { CheckSalvar, SwitchSalvar } from "@/components/CampoSalvar";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { GraduationCap, Pencil, Plus, Search, ShieldAlert, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/modules/atendimento/components/inbox/app-shell";
import { EMPTY_TRAINING, TrainingDialog } from "@/modules/atendimento/components/inbox/training-dialog";
import { meQuery, profilesQuery } from "@/modules/atendimento/lib/inbox-data";
import { trainingActions, trainingsQuery, type TrainingInput, type TrainingRow } from "@/modules/atendimento/lib/ai-training-data";
import { TRAINING_AUDIENCES, normalize, type Training } from "@/modules/atendimento/lib/suggest-context";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/modules/atendimento/components/ui/alert-dialog";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Switch } from "@/modules/atendimento/components/ui/switch";
import { cn } from "@/modules/atendimento/lib/utils";

const TITLE = "Treinar IA · Anjo Host Atendimento";
const DESC = "Ensine a IA da Anjo Host a responder do jeito da equipe em cada situação de atendimento.";

export const Route = createFileRoute("/atendimento/_authenticated/treinar-ia")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TrainingPage,
});

const audienceLabel = (a: string) => TRAINING_AUDIENCES.find((x) => x.id === a)?.label ?? a;

const toInput = (t: TrainingRow): TrainingInput => ({
  situation: t.situation,
  guidance: t.guidance,
  example_reply: t.example_reply ?? "",
  audience: t.audience as Training["audience"],
  active: t.active,
});

function TrainingPage() {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: list, isLoading } = useQuery({ ...trainingsQuery, enabled: Boolean(me?.isAdmin) });
  const { data: profiles } = useQuery(profilesQuery);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; initial: TrainingInput } | null>(null);
  const [removing, setRemoving] = useState<TrainingRow | null>(null);

  const names = useMemo(
    () => new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email || "Atendente"])),
    [profiles],
  );

  const filtered = useMemo(() => {
    const q = normalize(search);
    if (!q) return list ?? [];
    return (list ?? []).filter((t) =>
      normalize(`${t.situation} ${t.guidance} ${t.example_reply ?? ""}`).includes(q),
    );
  }, [list, search]);

  const refresh = () => qc.invalidateQueries({ queryKey: trainingsQuery.queryKey });

  const toggle = async (t: TrainingRow, active: boolean) => {
    try {
      await trainingActions.setActive(t.id, active);
      await refresh();
    } catch {
      toast.error("Não foi possível alterar");
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await trainingActions.remove(removing.id);
      await refresh();
      toast.success("Treinamento apagado");
    } catch {
      toast.error("Não foi possível apagar");
    } finally {
      setRemoving(null);
    }
  };

  const activeCount = (list ?? []).filter((t) => t.active).length;

  return (
    <AppShell>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {me && !me.isAdmin ? (
          <div className="mx-auto max-w-md px-6 py-24 text-center">
            <ShieldAlert className="mx-auto size-10 text-primary" />
            <h1 className="mt-4 text-2xl font-semibold">Só para Supervisão e Master</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Só a Supervisão e o Master podem ensinar a IA. Peça a eles para cadastrar a situação.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl px-6 py-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
                  <GraduationCap className="size-6 text-primary" />
                  Treinar IA
                </h1>
                <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                  Cadastre situações e o jeito certo de responder. Quando uma conversa se encaixar, a IA segue o
                  treinamento ao sugerir respostas. {activeCount > 0 && `${activeCount} ativo(s).`}
                </p>
              </div>
              <Button onClick={() => setEditing({ id: null, initial: EMPTY_TRAINING })}>
                <Plus /> Nova situação
              </Button>
            </div>

            <div className="relative mt-6">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar situação…"
                className="pl-9"
              />
            </div>

            <div className="mt-4 space-y-3">
              {isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Carregando…</p>}
              {!isLoading && filtered.length === 0 && (
                <div className="rounded-xl border border-dashed px-6 py-12 text-center">
                  <p className="font-medium">{search ? "Nada encontrado" : "Nenhuma situação cadastrada ainda"}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Ex.: "hóspede pede early check-in", "proprietário pergunta do repasse", "reclamação de barulho".
                  </p>
                </div>
              )}
              {filtered.map((t) => (
                <article
                  key={t.id}
                  className={cn("rounded-xl border bg-card p-4 transition-opacity", !t.active && "opacity-60")}
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-semibold">{t.situation}</h2>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                          {audienceLabel(t.audience)}
                        </span>
                      </div>
                      {t.guidance && <p className="mt-1.5 text-sm whitespace-pre-wrap">{t.guidance}</p>}
                      {t.example_reply && (
                        <p className="mt-2 rounded-lg bg-primary/5 px-3 py-2 text-sm whitespace-pre-wrap text-foreground/90">
                          {t.example_reply}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {t.updated_by && names.get(t.updated_by) ? `${names.get(t.updated_by)} · ` : ""}
                        {format(new Date(t.updated_at), "dd/MM/yyyy HH:mm")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <SwitchSalvar
                        valor={t.active}
                        onSalvar={async (v) => { await trainingActions.setActive(t.id, v); await refresh(); }}
                        aria-label={t.active ? "Desativar" : "Ativar"}
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setEditing({ id: t.id, initial: toInput(t) })}
                        aria-label="Editar"
                      >
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => setRemoving(t)} aria-label="Apagar">
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      <TrainingDialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        id={editing?.id ?? null}
        initial={editing?.initial ?? EMPTY_TRAINING}
      />

      <AlertDialog open={Boolean(removing)} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar este treinamento?</AlertDialogTitle>
            <AlertDialogDescription>
              A IA deixa de usar esta situação. Se quiser só pausar, use o botão de ativar/desativar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
