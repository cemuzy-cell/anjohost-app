import { locale } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { ENTRY_LABELS, useMe } from "@/modules/rh/hooks/use-me";
import { Button } from "@/modules/rh/components/ui/button";
import { StatusBadge } from "./painel";

export const Route = createFileRoute("/rh/_authenticated/equipe")({
  head: () => ({ meta: [{ title: "Aprovar pontos — Anjo Host ERP" }, { name: "description", content: "Revisão de pontos da equipe." }] }),
  component: Equipe,
});

function Photo({ path }: { path: string | null }) {
  const q = useQuery({
    queryKey: ["photo", path],
    enabled: !!path,
    queryFn: async () => (await supabase.storage.from("faces").createSignedUrl(path!, 600)).data?.signedUrl ?? null,
  });
  if (!q.data) return <div className="h-14 w-14 rounded-lg bg-muted" />;
  return <img src={q.data} alt="" className="h-14 w-14 rounded-lg object-cover -scale-x-100" />;
}

function Equipe() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"pendente" | "todos">("pendente");

  const q = useQuery({
    queryKey: ["equipe", filter, me?.id],
    enabled: !!me,
    queryFn: async () => {
      let query = supabase
        .from("time_entries")
        .select("*")
        .neq("user_id", me!.id)
        .order("created_at", { ascending: false })
        .limit(200);
      if (filter === "pendente") query = query.eq("status", "pendente");
      const { data } = await query;
      const ids = [...new Set((data ?? []).map((d) => d.user_id))];
      const { data: profs } = ids.length ? await supabase.from("profiles").select("id, full_name, email, face_photo_path").in("id", ids) : { data: [] };
      const pm = new Map((profs ?? []).map((p) => [p.id, p]));
      return (data ?? []).map((d) => ({ ...d, profile: pm.get(d.user_id) }));
    },
  });

  async function decide(id: string, status: "aprovado" | "rejeitado") {
    const { error } = await supabase.from("time_entries").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "aprovado" ? "Aprovado" : "Rejeitado");
    qc.invalidateQueries({ queryKey: ["equipe"] });
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold">Aprovar pontos</h1>
        <div className="flex gap-2">
          <Button variant={filter === "pendente" ? "default" : "outline"} size="sm" onClick={() => setFilter("pendente")}>Pendentes</Button>
          <Button variant={filter === "todos" ? "default" : "outline"} size="sm" onClick={() => setFilter("todos")}>Todos</Button>
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {(q.data ?? []).length === 0 && <p className="text-muted-foreground">Nada por aqui.</p>}
        {q.data?.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
            <div className="flex gap-2">
              <Photo path={e.profile?.face_photo_path ?? null} />
              <Photo path={e.photo_path} />
            </div>
            <div className="min-w-48 flex-1">
              <p className="font-medium">{e.profile?.full_name || e.profile?.email}</p>
              <p className="text-sm text-muted-foreground">
                {ENTRY_LABELS[e.entry_type]} · {new Date(e.created_at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}
              </p>
              <p className="text-xs text-muted-foreground">
                Rosto: {e.face_match == null ? "não verificado" : e.face_match ? `confere (${Math.round(Number(e.face_confidence) * 100)}%)` : "não confere"}
                {e.distance_m != null && ` · ${e.distance_m} m do local`}
                {e.latitude != null && (
                  <> · <a className="underline" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${e.latitude},${e.longitude}`}>ver mapa</a></>
                )}
              </p>
              {e.note && <p className="text-xs text-muted-foreground">{e.note}</p>}
            </div>
            <StatusBadge status={e.status} />
            {e.status === "pendente" && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => decide(e.id, "aprovado")}>Aprovar</Button>
                <Button size="sm" variant="outline" onClick={() => decide(e.id, "rejeitado")}>Rejeitar</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
