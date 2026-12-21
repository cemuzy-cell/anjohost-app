import { locale } from "@/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { useMe } from "@/modules/limpezas/lib/app";
import { useSettings } from "@/modules/limpezas/lib/settings";

export function ObservationsThread({
  apartmentId,
  cleaningId,
  showContext = false,
}: {
  apartmentId?: string | null;
  cleaningId?: string | null;
  showContext?: boolean;
}) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const [body, setBody] = useState("");
  const key = ["observations", apartmentId ?? null, cleaningId ?? null];

  const { data = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      let q = supabase
        .from("observations")
        .select("*, apartments(name)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (cleaningId) q = q.eq("cleaning_id", cleaningId);
      else if (apartmentId) q = q.eq("apartment_id", apartmentId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("observations").insert({
        body,
        apartment_id: apartmentId ?? null,
        cleaning_id: cleaningId ?? null,
        author_id: me!.user.id,
        author_name: me?.profile?.full_name ?? me?.user.email ?? "",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["observations"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const canWrite = !(me?.role === "cleaner" && settings && !settings.perms.allow_observations);

  return (
    <div>
      {canWrite && <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (me?.preview) { toast.info("Modo visualização: nada é salvo."); return; }
          if (body.trim()) add.mutate();
        }}
      >
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Escreva uma observação…"
          rows={2}
        />
        <Button type="submit" size="sm" className="self-end rounded-full" disabled={add.isPending}>
          Publicar
        </Button>
      </form>}
      <div className="mt-4 space-y-3">
        {data.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma observação ainda.</p>}
        {data.map((o) => (
          <div key={o.id} className="flex gap-3">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
              {(o.author_name ?? "?")[0]?.toUpperCase()}
            </div>
            <div className="text-sm leading-snug">
              <span className="font-semibold">{o.author_name}</span>{" "}
              <span className="text-muted-foreground">
                · {new Date(o.created_at).toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" })}
                {showContext && o.apartments?.name ? ` · ${o.apartments.name}` : ""}
              </span>
              <p className="mt-0.5 whitespace-pre-wrap text-foreground/90">{o.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
