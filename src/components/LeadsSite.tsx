import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Loader2, Mail, MessageCircle, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Vazio } from "@/components/Painel";
import { IDIOMAS_SITE, PAISES_SITE, linkResposta } from "@/lib/leads-site";

type Lead = { id: string; created_at: string; nome: string; pais: string; canal: string; contato: string; imoveis: string; idioma: string | null; pagina: string | null; status: string };
const STATUS: Record<string, string> = { novo: "Novo", em_contato: "Em contato", cliente: "Virou cliente", perdido: "Perdido" };
const ICONE: Record<string, typeof Mail> = { whatsapp: MessageCircle, telegram: Send, email: Mail };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Contatos deixados no formulário do site (só o master vê). */
export function LeadsSite() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const carregar = useCallback(async () => {
    const { data, error } = await db.from("ah_leads_site").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) toast.error(error.message);
    setLeads((data as Lead[]) ?? []);
  }, []);
  useEffect(() => void carregar(), [carregar]);

  async function mudar(id: string, status: string) {
    const { error } = await db.from("ah_leads_site").update({ status }).eq("id", id);
    if (error) return void toast.error(error.message);
    setLeads((l) => l?.map((x) => (x.id === id ? { ...x, status } : x)) ?? null);
  }

  if (!leads) return <div className="flex justify-center py-16 text-[#6A6259]"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!leads.length) return <Vazio>Nenhum contato do site ainda. Eles aparecem aqui assim que alguém preencher o formulário em anjohost.com.br.</Vazio>;
  const novos = leads.filter((l) => l.status === "novo").length;
  return (
    <div>
      <p className="mb-3 text-sm text-[#6A6259]">{leads.length} contato(s) · {novos} novo(s)</p>
      <div className="overflow-x-auto rounded-2xl border border-[#E4DCCF] bg-white">
        <table className="w-full text-sm">
          <thead className="bg-[#F6F1E8] text-left text-xs uppercase tracking-wide text-[#6A6259]">
            <tr><th className="px-4 py-3">Quando</th><th className="px-4 py-3">Nome</th><th className="px-4 py-3">País</th><th className="px-4 py-3">Idioma</th><th className="px-4 py-3">Imóveis</th><th className="px-4 py-3">Contato</th><th className="px-4 py-3">Status</th></tr>
          </thead>
          <tbody>
            {leads.map((l) => {
              const Icone = ICONE[l.canal] ?? Mail;
              return (
                <tr key={l.id} className="border-t border-[#EFE8DC]">
                  <td className="whitespace-nowrap px-4 py-3 text-[#6A6259]">{new Date(l.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-4 py-3 font-medium text-[#1A201E]">{l.nome}</td>
                  <td className="px-4 py-3">{PAISES_SITE[l.pais] ?? l.pais}</td>
                  <td className="px-4 py-3">{l.idioma ? (IDIOMAS_SITE as Record<string, string>)[l.idioma] ?? l.idioma : "—"}</td>
                  <td className="px-4 py-3">{l.imoveis}</td>
                  <td className="px-4 py-3">
                    <a href={linkResposta(l.canal, l.contato)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[#1E3D3A] hover:underline">
                      <Icone className="h-3.5 w-3.5" />{l.contato}<ExternalLink className="h-3 w-3 opacity-50" />
                    </a>
                  </td>
                  <td className="px-4 py-3">
                    <select value={l.status} onChange={(e) => mudar(l.id, e.target.value)} className="rounded-lg border border-[#E4DCCF] bg-white px-2 py-1 text-xs">
                      {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
