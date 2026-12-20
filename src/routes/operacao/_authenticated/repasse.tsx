import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { CheckCheck, Send } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { demandsQuery, handoversQuery, meQuery, nameOf, teamQuery } from "@/modules/operacao/lib/data";
import { SHIFTS, STATUS_LABEL, currentShift, shiftHoursLabel, type ShiftKind } from "@/modules/operacao/lib/constants";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { AiTextField } from "@/modules/operacao/components/ai-text-field";
import { ShiftBadge, StatusBadge } from "@/modules/operacao/components/badges";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import { Checkbox } from "@/modules/operacao/components/ui/checkbox";
import { Label } from "@/modules/operacao/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";

export const Route = createFileRoute("/operacao/_authenticated/repasse")({
  head: () => ({ meta: [{ title: "Repasse de turno · Operação Dia e Noite" }] }),
  component: RepassePage,
});

function RepassePage() {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const { data: demands = [] } = useQuery(demandsQuery);
  const { data: handovers = [] } = useQuery(handoversQuery);
  const [shift, setShift] = useState<ShiftKind>("day");
  const [summary, setSummary] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [receiveNote, setReceiveNote] = useState<Record<string, string>>({});

  useEffect(() => setShift(currentShift()), []);

  const openDemands = useMemo(() => demands.filter((d) => d.status !== "finalizada"), [demands]);
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (initialized || openDemands.length === 0) return;
    setSelected(new Set(openDemands.map((d) => d.id)));
    setInitialized(true);
  }, [openDemands, initialized]);

  const send = useMutation({
    mutationFn: async () => {
      const text = summary.trim();
      if (text.length < 3) throw new Error("Escreva um resumo do turno");
      if (text.length > 4000) throw new Error("Resumo muito longo");
      const { error } = await supabase
        .from("shift_handovers")
        .insert({ shift, summary: text, demand_ids: Array.from(selected) });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["handovers"] });
      setSummary("");
      toast.success("Repasse enviado para o próximo turno");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const receive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("shift_handovers")
        .update({
          status: "recebido",
          received_by: me?.id ?? null,
          received_at: new Date().toISOString(),
          received_note: receiveNote[id]?.trim() || null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["handovers"] });
      toast.success("Recebimento confirmado");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const demandById = new Map(demands.map((d) => [d.id, d]));

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <PageHeader title="Repasse de turno" subtitle="Passe o bastão com tudo o que ficou em aberto" />

      <section className="rounded-2xl border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Encerrar meu turno</h2>
          <Select value={shift} onValueChange={(v) => setShift(v as ShiftKind)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="day">{SHIFTS.day.label} · {shiftHoursLabel("day")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <AiTextField
          field="handover"
          value={summary}
          onValueChange={setSummary}
          context={() =>
            `Demandas em aberto a repassar:\n${
              openDemands
                .filter((d) => selected.has(d.id))
                .slice(0, 40)
                .map((d) => `- #${d.code} ${d.title} (${STATUS_LABEL[d.status]}${d.property ? `, ${d.property}` : ""}${d.pending_reason ? `; pendente: ${d.pending_reason}` : ""})`)
                .join("\n") || "(nenhuma)"
            }`
          }
          rows={4}
          maxLength={4000}
          placeholder="Resumo do turno: ocorrências, recados, o que o próximo turno precisa saber…"
          wrapperClassName="mt-4"
        />
        <div className="mt-5">
          <div className="mb-2 text-sm font-semibold">
            Demandas em aberto a repassar ({selected.size}/{openDemands.length})
          </div>
          {openDemands.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma demanda em aberto. Turno limpo!</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-auto rounded-xl border p-2">
              {openDemands.map((d) => (
                <li key={d.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-secondary">
                  <Checkbox
                    id={`d-${d.id}`}
                    checked={selected.has(d.id)}
                    onCheckedChange={(c) =>
                      setSelected((prev) => {
                        const n = new Set(prev);
                        if (c) n.add(d.id);
                        else n.delete(d.id);
                        return n;
                      })
                    }
                  />
                  <Label htmlFor={`d-${d.id}`} className="flex flex-1 cursor-pointer items-center justify-between gap-2 font-normal">
                    <span className="truncate">
                      <span className="font-mono text-xs text-muted-foreground">#{d.code}</span> {d.title}
                    </span>
                    <StatusBadge status={d.status} />
                  </Label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-5 flex justify-end">
          <Button variant="brand" onClick={() => send.mutate()} disabled={send.isPending}>
            <Send /> Enviar repasse
          </Button>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Histórico de repasses
        </h2>
        {handovers.length === 0 ? (
          <Empty text="Nenhum repasse registrado ainda." />
        ) : (
          <div className="space-y-3">
            {handovers.map((h) => {
              const canReceive = h.status === "enviado" && h.from_user !== me?.id;
              return (
                <article key={h.id} className="rounded-xl border bg-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShiftBadge shift={h.shift} />
                      <span className="text-sm font-semibold">{nameOf(team, h.from_user)}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(h.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </span>
                    </div>
                    {h.status === "recebido" ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-status-done">
                        <CheckCheck className="size-4" /> Recebido por {nameOf(team, h.received_by)}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-status-pending">Aguardando recebimento</span>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm">{h.summary}</p>
                  {h.demand_ids.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {h.demand_ids.map((id) => {
                        const d = demandById.get(id);
                        if (!d) return null;
                        return (
                          <Link
                            key={id}
                            to="/operacao/demandas/$id"
                            params={{ id }}
                            className="rounded-full border bg-secondary px-3 py-1 text-xs hover:border-primary/50"
                          >
                            #{d.code} {d.title.slice(0, 32)}
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                  {h.received_note ? (
                    <p className="mt-3 text-xs text-muted-foreground">Nota do recebimento: {h.received_note}</p>
                  ) : null}
                  {canReceive ? (
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <AiTextField
                        field="handover_note"
                        rows={1}
                        placeholder="Observação (opcional)"
                        value={receiveNote[h.id] ?? ""}
                        maxLength={1000}
                        onValueChange={(v) => setReceiveNote((p) => ({ ...p, [h.id]: v }))}
                        context={() => `Resumo do repasse recebido:\n${h.summary}`}
                        wrapperClassName="flex-1"
                      />
                      <Button variant="soft" onClick={() => receive.mutate(h.id)}>
                        <CheckCheck /> Confirmar recebimento
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
