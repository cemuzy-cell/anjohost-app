import { locale } from "@/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FileText, MapPin, Phone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";
import { Button } from "@/modules/limpezas/components/ui/button";

const KIND: Record<string, string> = { maintenance: "Manutenção/prestador", cleaner: "Diarista de limpeza" };
const STATUS_TABS = [
  { k: "pendente", l: "Aguardando" },
  { k: "aprovado", l: "Aprovados" },
  { k: "recusado", l: "Recusados" },
] as const;

async function signed(path: string | null) {
  if (!path) return null;
  const { data } = await supabase.storage.from("cadastros").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

function Photo({ path }: { path: string | null }) {
  const { data: url } = useQuery({ queryKey: ["cad-signed", path], queryFn: () => signed(path), enabled: !!path, staleTime: 30 * 60 * 1000 });
  return url ? (
    <img src={url} alt="" className="size-16 shrink-0 rounded-full object-cover" />
  ) : (
    <div className="grid size-16 shrink-0 place-items-center rounded-full bg-accent text-xs text-muted-foreground">sem foto</div>
  );
}

const fmtDoc = (d: string) =>
  d.length === 11
    ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
    : d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");

export function ProfessionalApplications() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof STATUS_TABS)[number]["k"]>("pendente");
  const { data: apps = [] } = useQuery({
    queryKey: ["applications"],
    queryFn: async () => {
      const { data, error } = await supabase.from("professional_applications").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const review = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
      const { error } = await supabase.rpc("review_professional", { _app: id, _approve: approve });
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.approve ? "Cadastro aprovado — o acesso já está liberado." : "Cadastro recusado.");
      qc.invalidateQueries({ queryKey: ["applications"] });
      qc.invalidateQueries({ queryKey: ["team"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const list = apps.filter((a) => a.status === tab);
  const pending = apps.filter((a) => a.status === "pendente").length;

  return (
    <section className="panel p-5 lg:col-span-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="eyebrow">Cadastros de profissionais</span>
          <p className="text-sm text-muted-foreground">Pessoas que se cadastraram pelo link público. Aprove para liberar o acesso.</p>
        </div>
        <div className="flex items-center rounded-full border bg-card p-1 text-sm">
          {STATUS_TABS.map((t) => (
            <button key={t.k} onClick={() => setTab(t.k)} className={`rounded-full px-3 py-1 font-medium ${tab === t.k ? "bg-primary text-primary-foreground" : ""}`}>
              {t.l}{t.k === "pendente" && pending ? ` (${pending})` : ""}
            </button>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nenhum cadastro aqui.</p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className="rounded-2xl border bg-card p-4">
              <div className="flex gap-3">
                <Photo path={a.photo_path} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg font-bold leading-tight">{a.company_name || a.full_name}</span>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">{KIND[a.kind] ?? a.kind}{a.person_type === "pj" ? " · Empresa" : ""}{a.tax_type === "mei" ? " · MEI" : a.tax_type === "cpf" ? " · CPF" : ""}</span>
                  </div>
                  {a.company_name && <div className="text-sm text-muted-foreground">Responsável: {a.full_name}</div>}
                  <div className="text-sm text-muted-foreground">{a.person_type === "pj" ? "CNPJ" : "CPF"} {fmtDoc(a.document_number)}</div>
                  {a.mei_cnpj && <div className="text-sm text-muted-foreground">CNPJ do MEI {fmtDoc(a.mei_cnpj)}</div>}
                  <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                    <span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{a.phone}</span>
                    <span className="truncate">{a.email}</span>
                  </div>
                </div>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex gap-1"><MapPin className="mt-0.5 size-3.5 shrink-0" /><span>{a.regions}</span></div>
                {a.address && <div><span className="text-muted-foreground">Endereço:</span> {a.address}</div>}
                <div><span className="text-muted-foreground">Disponibilidade:</span> {a.availability}</div>
                <div><span className="text-muted-foreground">Experiência:</span> {a.experience}</div>
              </dl>
              <div className="mt-2 flex flex-wrap gap-1">
                {a.services.map((s) => <span key={s} className="rounded-full bg-accent px-2 py-0.5 text-xs">{s}</span>)}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" className="rounded-full" disabled={!a.document_path} onClick={async () => {
                  const u = await signed(a.document_path);
                  if (u) window.open(u, "_blank", "noopener"); else toast.error("Documento não enviado.");
                }}>
                  <FileText className="size-4" /> {a.document_path ? "Ver documento" : "Sem documento"}
                </Button>
                <span className="text-xs text-muted-foreground">Enviado em {new Date(a.created_at).toLocaleDateString(locale())}</span>
                <div className="ml-auto flex gap-2">
                  {a.status !== "recusado" && (
                    <Button size="sm" variant="outline" className="rounded-full" disabled={review.isPending} onClick={() => { if (window.confirm(a.status === "aprovado" ? "Retirar o acesso desta pessoa?" : "Recusar este cadastro?")) review.mutate({ id: a.id, approve: false }); }}>
                      {a.status === "aprovado" ? "Retirar acesso" : "Recusar"}
                    </Button>
                  )}
                  {a.status !== "aprovado" && (
                    <Button size="sm" className="rounded-full" disabled={review.isPending} onClick={() => review.mutate({ id: a.id, approve: true })}>Aprovar</Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Link para divulgar: <b>{typeof window !== "undefined" ? window.location.origin : ""}/cadastro</b>
      </p>
    </section>
  );
}
