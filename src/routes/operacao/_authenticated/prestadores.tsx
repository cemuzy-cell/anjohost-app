import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Building2, HardHat, Pencil, Phone, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/modules/operacao/integrations/supabase/client";
import { meQuery, providersQuery, type Provider } from "@/modules/operacao/lib/data";
import { PROVIDER_SPECIALTIES, isManager, isValidPhone } from "@/modules/operacao/lib/constants";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Label } from "@/modules/operacao/components/ui/label";
import { Textarea } from "@/modules/operacao/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/modules/operacao/components/ui/dialog";
import { cn } from "@/modules/operacao/lib/utils";

export const Route = createFileRoute("/operacao/_authenticated/prestadores")({
  head: () => ({
    meta: [
      { title: "Prestadores · Operação Dia e Noite" },
      { name: "description", content: "Cadastro de prestadores de mão de obra especializada da Anjo Host." },
      { property: "og:title", content: "Prestadores · Operação Dia e Noite" },
      { property: "og:description", content: "Cadastro de prestadores de mão de obra especializada da Anjo Host." },
    ],
  }),
  component: PrestadoresPage,
});

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome (mín. 2 letras)").max(200),
  company: z.string().trim().max(200),
  phone: z.string().trim().max(30).refine(isValidPhone, "Celular inválido — use DDD + número"),
  notes: z.string().trim().max(1000),
});

function PrestadoresPage() {
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const { data: providers = [], isLoading } = useQuery(providersQuery);
  const [editing, setEditing] = useState<Provider | "new" | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const manager = isManager(me?.role);

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("service_providers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["providers"] });
      toast.success("Prestador excluído");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async (p: Provider) => {
      const { error } = await supabase.from("service_providers").update({ active: !p.active }).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["providers"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const term = q.trim().toLowerCase();
  const shown = providers.filter(
    (p) =>
      (filter === "all" || p.specialty === filter) &&
      (!term || `${p.name} ${p.company} ${p.phone}`.toLowerCase().includes(term)),
  );

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <PageHeader
        title="Prestadores"
        subtitle="Profissionais de mão de obra especializada para usar nas demandas"
        action={
          <Button variant="brand" onClick={() => setEditing("new")}>
            <Plus /> Novo prestador
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nome, empresa, celular" className="pl-9" />
        </div>
        <div className="flex flex-wrap gap-2">
          {["all", ...PROVIDER_SPECIALTIES].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                filter === s ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/40",
              )}
            >
              {s === "all" ? "Todos" : s}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Empty text="Carregando…" />
      ) : shown.length === 0 ? (
        <Empty text={providers.length ? "Nenhum prestador com esse filtro." : "Nenhum prestador cadastrado ainda."} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((p) => {
            const digits = p.phone.replace(/\D/g, "");
            return (
              <div key={p.id} className={cn("rounded-2xl border bg-card p-4", !p.active && "opacity-60")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-display text-lg font-semibold">
                      <HardHat className="size-4 shrink-0 text-primary" />
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      {p.specialty ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                          {p.specialty}
                        </span>
                      ) : null}
                      {p.company ? (
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="size-3.5" /> {p.company}
                        </span>
                      ) : null}
                      {p.phone ? (
                        <a href={`tel:${digits}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                          <Phone className="size-3.5" /> {p.phone}
                        </a>
                      ) : null}
                      {!p.active ? <span className="text-xs font-semibold">Inativo</span> : null}
                    </div>
                    {p.notes ? <p className="mt-2 whitespace-pre-wrap text-sm">{p.notes}</p> : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" aria-label={`Editar ${p.name}`} onClick={() => setEditing(p)}>
                      <Pencil />
                    </Button>
                    {manager ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Excluir ${p.name}`}
                        onClick={() => confirm(`Excluir ${p.name}?`) && remove.mutate(p.id)}
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle.mutate(p)}
                  className="mt-3 text-xs text-muted-foreground hover:text-primary"
                >
                  {p.active ? "Marcar como inativo" : "Reativar"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <ProviderDialog key={editing === "new" ? "new" : editing?.id ?? "closed"} provider={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function ProviderDialog({ provider, onClose }: { provider: Provider | "new" | null; onClose: () => void }) {
  const qc = useQueryClient();
  const existing = provider && provider !== "new" ? provider : null;
  const [specialty, setSpecialty] = useState(existing?.specialty ?? "");

  const save = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      const row = { ...v, specialty };
      const { error } = existing
        ? await supabase.from("service_providers").update(row).eq("id", existing.id)
        : await supabase.from("service_providers").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["providers"] });
      toast.success(existing ? "Prestador atualizado" : "Prestador cadastrado");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = schema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos"); return; }
    if (!specialty) { toast.error("Escolha a especialidade"); return; }
    save.mutate(parsed.data);
  }

  return (
    <Dialog open={provider !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{existing ? "Editar prestador" : "Novo prestador"}</DialogTitle>
          <DialogDescription>Fica disponível para escolher nas demandas de mão de obra especializada.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <Label className="mb-2 block">Especialidade</Label>
            <div className="flex flex-wrap gap-2">
              {PROVIDER_SPECIALTIES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpecialty(s)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                    specialty === s ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:border-primary/40",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp_name">Nome</Label>
            <Input id="sp_name" name="name" defaultValue={existing?.name ?? ""} maxLength={200} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sp_company">Empresa</Label>
              <Input id="sp_company" name="company" defaultValue={existing?.company ?? ""} maxLength={200} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sp_phone">Celular</Label>
              <Input
                id="sp_phone"
                name="phone"
                type="tel"
                inputMode="tel"
                defaultValue={existing?.phone ?? ""}
                maxLength={30}
                placeholder="(21) 99999-9999"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sp_notes">Observações</Label>
            <Textarea id="sp_notes" name="notes" rows={2} maxLength={1000} defaultValue={existing?.notes ?? ""} placeholder="Ex.: atende só zona sul, cobra visita" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="brand" disabled={save.isPending}>
              {save.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
