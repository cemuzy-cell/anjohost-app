import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Link2, Loader2, Search, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/atendimento/integrations/supabase/client";
import { hubLinksQuery } from "@/modules/atendimento/lib/inbox-data";
import { listOwnerProperties } from "@/modules/atendimento/lib/owner-report.functions";
import { hubOwners } from "@/modules/atendimento/lib/owner-report-rules";
import { normalize } from "@/modules/atendimento/lib/suggest-context";
import { Button } from "@/modules/atendimento/components/ui/button";
import { Checkbox } from "@/modules/atendimento/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/atendimento/components/ui/dialog";
import { Input } from "@/modules/atendimento/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/modules/atendimento/components/ui/tabs";

type Row = { id: string; title: string; subtitle: string; suggested: boolean };

function PickList({
  rows,
  selected,
  toggle,
  empty,
}: {
  rows: Row[];
  selected: Set<string>;
  toggle: (id: string) => void;
  empty: string;
}) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="max-h-[45vh] divide-y overflow-y-auto rounded-md border">
      {rows.map((r) => (
        <li key={r.id}>
          <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-secondary/60">
            <Checkbox className="mt-0.5" checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {r.title}
                {r.suggested && (
                  <span className="ml-2 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    sugerido
                  </span>
                )}
              </span>
              {r.subtitle && <span className="block truncate text-xs text-muted-foreground">{r.subtitle}</span>}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Links an owner conversation to Investor Hub owners (all their apartments) and/or specific apartments. */
export function HubLinkDialog({
  open,
  onOpenChange,
  conversationId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  conversationId: string;
}) {
  const qc = useQueryClient();
  const list = useServerFn(listOwnerProperties);
  const { data: links } = useQuery({ ...hubLinksQuery(conversationId), enabled: open });
  const dir = useQuery({
    queryKey: ["owner-report-properties", conversationId],
    queryFn: () => list({ data: { conversationId } }),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const [tab, setTab] = useState<"owner" | "property">("owner");
  const [q, setQ] = useState("");
  const [owners, setOwners] = useState<Set<string>>(new Set());
  const [apartments, setApartments] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !links) return;
    setOwners(new Set(links.filter((l) => l.kind === "owner").map((l) => l.hub_id)));
    setApartments(new Set(links.filter((l) => l.kind === "property").map((l) => l.hub_id)));
    setQ("");
  }, [open, links]);

  const result = dir.data;
  const props = result?.ok ? result.properties : [];
  const suggested = useMemo(() => new Set(result?.ok ? result.suggested : []), [result]);
  const ownerList = useMemo(() => hubOwners(props), [props]);
  const suggestedOwners = useMemo(
    () => new Set(props.filter((p) => suggested.has(p.id)).flatMap((p) => p.ownerIds)),
    [props, suggested],
  );

  const needle = normalize(q);
  const match = (...parts: string[]) => !needle || normalize(parts.join(" ")).includes(needle);
  const bySuggested = (a: Row, b: Row) => Number(b.suggested) - Number(a.suggested) || a.title.localeCompare(b.title, "pt-BR");

  const ownerRows: Row[] = ownerList
    .map((o) => {
      const names = props.filter((p) => p.ownerIds.includes(o.id)).map((p) => p.name);
      return {
        id: o.id,
        title: o.name,
        subtitle: `${o.apartments} apartamento${o.apartments === 1 ? "" : "s"}: ${names.join(", ")}`,
        suggested: suggestedOwners.has(o.id),
      };
    })
    .filter((r) => match(r.title, r.subtitle))
    .sort(bySuggested);

  const apartmentRows: Row[] = props
    .map((p) => ({ id: p.id, title: p.name, subtitle: p.owners.join(", "), suggested: suggested.has(p.id) }))
    .filter((r) => match(r.title, r.subtitle))
    .sort(bySuggested);

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void) => (id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  };

  const save = async () => {
    setSaving(true);
    try {
      const current = links ?? [];
      const want = [
        ...[...owners].map((id) => ({ kind: "owner" as const, hub_id: id, label: ownerList.find((o) => o.id === id)?.name ?? "" })),
        ...[...apartments].map((id) => ({ kind: "property" as const, hub_id: id, label: props.find((p) => p.id === id)?.name ?? "" })),
      ];
      const key = (l: { kind: string; hub_id: string }) => `${l.kind}:${l.hub_id}`;
      const wantKeys = new Set(want.map(key));
      const haveKeys = new Set(current.map(key));
      const remove = current.filter((l) => !wantKeys.has(key(l))).map((l) => l.id);
      const add = want.filter((l) => !haveKeys.has(key(l)));
      if (remove.length) {
        const { error } = await supabase.from("conversation_hub_links").delete().in("id", remove);
        if (error) throw error;
      }
      if (add.length) {
        const { error } = await supabase.from("conversation_hub_links").insert(
          add.map((l) => ({ ...l, label: l.label.slice(0, 300), conversation_id: conversationId })),
        );
        if (error) throw error;
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["hub-links", conversationId] }),
        qc.invalidateQueries({ queryKey: ["owner-report-properties", conversationId] }),
      ]);
      toast.success(want.length ? "Vínculo salvo" : "Vínculo removido");
      onOpenChange(false);
    } catch (e) {
      console.error("hub link save failed", e);
      toast.error("Não foi possível salvar o vínculo. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  const total = owners.size + apartments.size;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-5" /> Vincular ao Investor Hub
          </DialogTitle>
          <DialogDescription>
            Escolha o proprietário (vale para todos os apartamentos dele) ou um ou mais apartamentos. O relatório do mês
            e as sugestões da IA passam a usar esse vínculo.
          </DialogDescription>
        </DialogHeader>

        {dir.isLoading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Buscando proprietários e apartamentos no Investor Hub…
          </p>
        ) : result && !result.ok ? (
          <p className="py-4 text-sm text-destructive">{result.error}</p>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Buscar por nome ou apartamento" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Tabs value={tab} onValueChange={(v) => setTab(v as "owner" | "property")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="owner">
                  <UserRound className="size-4" /> Proprietário{owners.size ? ` (${owners.size})` : ""}
                </TabsTrigger>
                <TabsTrigger value="property">
                  <Building2 className="size-4" /> Apartamentos{apartments.size ? ` (${apartments.size})` : ""}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="owner">
                <PickList rows={ownerRows} selected={owners} toggle={toggle(owners, setOwners)} empty="Nenhum proprietário encontrado" />
              </TabsContent>
              <TabsContent value="property">
                <PickList
                  rows={apartmentRows}
                  selected={apartments}
                  toggle={toggle(apartments, setApartments)}
                  empty="Nenhum apartamento encontrado"
                />
              </TabsContent>
            </Tabs>
          </div>
        )}

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {total ? `${total} selecionado${total === 1 ? "" : "s"}` : "Nada selecionado"}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void save()} disabled={saving || !result?.ok}>
              {saving ? <Loader2 className="animate-spin" /> : <Link2 />} Salvar vínculo
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
