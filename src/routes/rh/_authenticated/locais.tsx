import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/modules/rh/integrations/supabase/client";
import { Button } from "@/modules/rh/components/ui/button";
import { Input } from "@/modules/rh/components/ui/input";
import { Label } from "@/modules/rh/components/ui/label";

export const Route = createFileRoute("/rh/_authenticated/locais")({
  head: () => ({ meta: [{ title: "Locais de trabalho — Anjo Host ERP" }, { name: "description", content: "Locais permitidos para ponto." }] }),
  component: Locais,
});

async function geocode(address: string) {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(address)}`, { headers: { "Accept-Language": "pt-BR" } });
  const j = (await r.json()) as { lat: string; lon: string }[];
  return j[0] ? { latitude: Number(j[0].lat), longitude: Number(j[0].lon) } : null;
}

function Locais() {
  const qc = useQueryClient();
  const [f, setF] = useState({ name: "", address: "", radius_m: "20" });
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["locais"],
    queryFn: async () => (await supabase.from("work_locations").select("*").order("name")).data ?? [],
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const pos = await geocode(f.address);
      if (!pos) { toast.error("Endereço não encontrado. Tente incluir número, bairro e cidade."); return; }
      const { error } = await supabase.from("work_locations").insert({ name: f.name, address: f.address, ...pos, radius_m: Number(f.radius_m) });
      if (error) { toast.error("Sem permissão para cadastrar."); return; }
      toast.success("Local cadastrado.");
      setF({ name: "", address: "", radius_m: "20" });
      qc.invalidateQueries({ queryKey: ["locais"] });
    } catch {
      toast.error("Não foi possível buscar o endereço.");
    } finally {
      setBusy(false);
    }
  }

  async function del(id: string) {
    if (!confirm("Remover este local?")) return;
    await supabase.from("work_locations").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["locais"] });
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-semibold">Locais de trabalho</h1>
      <p className="text-sm text-muted-foreground">O funcionário escolhe o local antes de bater o ponto. É aprovado automaticamente se estiver dentro do raio.</p>
      <form onSubmit={add} className="mt-6 grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-4">
        <div className="space-y-2 sm:col-span-4"><Label>Nome</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Obra Centro" /></div>
        <div className="space-y-2 sm:col-span-3"><Label>Endereço completo</Label><Input required value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Rua, número, bairro, cidade - UF" /></div>
        <div className="space-y-2"><Label>Raio (metros)</Label><Input type="number" required value={f.radius_m} onChange={(e) => setF({ ...f, radius_m: e.target.value })} /></div>
        <Button type="submit" disabled={busy} className="sm:col-span-4">{busy ? "Buscando endereço..." : "Adicionar local"}</Button>
      </form>
      <ul className="mt-6 space-y-2">
        {q.data?.map((l) => (
          <li key={l.id} className="flex items-center justify-between rounded-xl border bg-card p-4">
            <div>
              <p className="font-medium">{l.name}</p>
              <p className="text-xs text-muted-foreground">{l.address ?? "Sem endereço"} · raio {l.radius_m} m</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => del(l.id)} aria-label="Excluir"><Trash2 className="h-4 w-4" /></Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
