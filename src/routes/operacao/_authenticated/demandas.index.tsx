import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { z } from "zod";
import { demandsQuery, meQuery, teamQuery } from "@/modules/operacao/lib/data";
import { CATEGORY_LABEL, CATEGORY_ORDER, isManager, type DemandCategory } from "@/modules/operacao/lib/constants";
import { PageHeader } from "@/modules/operacao/components/app-shell";
import { DemandCard } from "@/modules/operacao/components/demand-card";
import { Empty } from "@/modules/operacao/components/empty";
import { Button } from "@/modules/operacao/components/ui/button";
import { Input } from "@/modules/operacao/components/ui/input";
import { Switch } from "@/modules/operacao/components/ui/switch";
import { Label } from "@/modules/operacao/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/modules/operacao/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/operacao/components/ui/select";

const tabs = ["ativas", "pendentes", "finalizadas", "todas"] as const;
type Tab = (typeof tabs)[number];

export const Route = createFileRoute("/operacao/_authenticated/demandas/")({
  validateSearch: z.object({ aba: z.enum(tabs).optional() }),
  head: () => ({ meta: [{ title: "Demandas · Operação Dia e Noite" }] }),
  component: DemandasPage,
});

function DemandasPage() {
  const { aba = "ativas" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: me } = useQuery(meQuery);
  const { data: demands = [], isLoading } = useQuery(demandsQuery);
  const { data: team = [] } = useQuery(teamQuery);
  const [category, setCategory] = useState<DemandCategory | "all">("all");
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState("");

  const counts = useMemo(
    () => ({
      ativas: demands.filter((d) => d.status === "aberta" || d.status === "em_andamento").length,
      pendentes: demands.filter((d) => d.status === "pendente").length,
      finalizadas: demands.filter((d) => d.status === "finalizada").length,
      todas: demands.length,
    }),
    [demands],
  );

  const filtered = demands.filter((d) => {
    if (aba === "ativas" && !(d.status === "aberta" || d.status === "em_andamento")) return false;
    if (aba === "pendentes" && d.status !== "pendente") return false;
    if (aba === "finalizadas" && d.status !== "finalizada") return false;
    if (category !== "all" && d.category !== category) return false;
    if (mine && d.assigned_to !== me?.id && d.created_by !== me?.id) return false;
    if (q) {
      const s = q.toLowerCase();
      const hay = `${d.code} ${d.title} ${d.property} ${d.guest_name ?? ""} ${d.reservation_code ?? ""}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl animate-rise">
      <PageHeader
        title="Demandas"
        subtitle={isManager(me?.role) ? "Todas as demandas da operação" : "Demandas da operação e as suas"}
        action={
          <Button asChild variant="brand">
            <Link to="/operacao/demandas/nova">
              <Plus /> Nova demanda
            </Link>
          </Button>
        }
      />

      <Tabs value={aba} onValueChange={(v) => navigate({ search: { aba: v as Tab } })}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="ativas">Ativas ({counts.ativas})</TabsTrigger>
          <TabsTrigger value="pendentes">Pendentes ({counts.pendentes})</TabsTrigger>
          <TabsTrigger value="finalizadas">Finalizadas ({counts.finalizadas})</TabsTrigger>
          <TabsTrigger value="todas">Todas ({counts.todas})</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por título, imóvel, hóspede, nº…"
            className="pl-9"
          />
        </div>
        <Select value={category} onValueChange={(v) => setCategory(v as DemandCategory | "all")}>
          <SelectTrigger className="w-[220px]">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {CATEGORY_ORDER.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch id="mine" checked={mine} onCheckedChange={setMine} />
          <Label htmlFor="mine">Somente minhas</Label>
        </div>
      </div>

      <div className="mt-6">
        {isLoading ? (
          <Empty text="Carregando…" />
        ) : filtered.length === 0 ? (
          <Empty text="Nenhuma demanda por aqui." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((d) => (
              <DemandCard key={d.id} demand={d} team={team} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
