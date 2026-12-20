import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { Button } from "@/modules/limpezas/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/modules/limpezas/components/ui/dialog";
import { Input } from "@/modules/limpezas/components/ui/input";
import { Label } from "@/modules/limpezas/components/ui/label";
import { Textarea } from "@/modules/limpezas/components/ui/textarea";
import { SIZE_LABEL, uploadFile, useCompanies, useSignedUrl, type AptSize } from "@/modules/limpezas/lib/app";

export function Cover({ path, className = "aspect-[16/10]" }: { path: string | null; className?: string }) {
  const { data: url } = useSignedUrl(path);
  return (
    <div className={`${className} w-full bg-blush`}>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : (
        <div className="grid h-full place-items-center text-xs font-semibold uppercase tracking-widest text-muted-foreground">Sem foto</div>
      )}
    </div>
  );
}

type Apt = {
  id?: string;
  name: string;
  company_id: string | null;
  address: string | null;
  neighborhood: string | null;
  size: AptSize;
  bedrooms: number;
  bathrooms: number;
  access_info: string | null;
  wifi: string | null;
  notes: string | null;
  photo_path: string | null;
  with_laundry?: boolean;
};

const EMPTY: Apt = {
  name: "", company_id: null, address: "", neighborhood: "", size: "1q", bedrooms: 1, bathrooms: 1,
  access_info: "", wifi: "", notes: "", photo_path: null, with_laundry: false,
};

export function ApartmentDialog({ initial, trigger }: { initial?: Apt; trigger?: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Apt>(initial ?? EMPTY);
  const [file, setFile] = useState<File | null>(null);
  const { data: companies = [] } = useCompanies();

  const save = useMutation({
    mutationFn: async () => {
      let photo_path = f.photo_path;
      if (file) photo_path = await uploadFile(file, "apartments");
      const row = { ...f, photo_path };
      delete (row as { id?: string }).id;
      const { error } = initial?.id
        ? await supabase.from("apartments").update(row).eq("id", initial.id)
        : await supabase.from("apartments").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Apartamento salvo");
      qc.invalidateQueries({ queryKey: ["apartments"] });
      qc.invalidateQueries({ queryKey: ["apartment"] });
      setOpen(false);
      if (!initial) setF(EMPTY);
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const sel = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button className="rounded-full"><Plus className="size-4" /> Novo apartamento</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{initial ? "Editar apartamento" : "Novo apartamento"}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5"><Label>Nome / identificação</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label>Cliente (empresa de temporada)</Label>
            <select className={sel} value={f.company_id ?? ""} onChange={(e) => setF({ ...f, company_id: e.target.value || null })}>
              <option value="">Nenhum</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Endereço</Label><Input value={f.address ?? ""} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Bairro</Label><Input value={f.neighborhood ?? ""} onChange={(e) => setF({ ...f, neighborhood: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Tamanho</Label>
              <select className={sel} value={f.size} onChange={(e) => setF({ ...f, size: e.target.value as AptSize })}>
                {Object.entries(SIZE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="space-y-1.5"><Label>Quartos</Label><Input type="number" min={0} value={f.bedrooms} onChange={(e) => setF({ ...f, bedrooms: +e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Banheiros</Label><Input type="number" min={0} value={f.bathrooms} onChange={(e) => setF({ ...f, bathrooms: +e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="size-4 accent-primary" checked={!!f.with_laundry} onChange={(e) => setF({ ...f, with_laundry: e.target.checked })} />
            Com lavanderia (usa a tabela de preço com lavanderia)
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Acesso (senha, chave)</Label><Input value={f.access_info ?? ""} onChange={(e) => setF({ ...f, access_info: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Wi-Fi</Label><Input value={f.wifi ?? ""} onChange={(e) => setF({ ...f, wifi: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><Label>Informações para a equipe</Label><Textarea value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Foto de capa</Label><Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
          <Button type="submit" className="w-full rounded-full" disabled={save.isPending}>Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
