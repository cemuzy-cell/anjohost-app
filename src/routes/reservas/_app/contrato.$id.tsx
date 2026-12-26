import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/modules/reservas/lib/db";
import { montarContrato, type Contrato, type DadosContrato, type ModeloContrato } from "@/modules/reservas/lib/contrato-reserva";

export const Route = createFileRoute("/reservas/_app/contrato/$id")({
  head: () => ({ meta: [{ title: "Contrato · Reservas · Anjo Host" }] }),
  component: ContratoPage,
});

const hojeBR = () => new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

function ContratoPage() {
  const { id } = Route.useParams();
  const [c, setC] = useState<Contrato | null>(null);
  const [cidade, setCidade] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data: r, error } = await db
        .from("ch_bookings")
        .select("id,listing_id,guest_name,documento,phone,email,guests,check_in,check_out,hora_entrada,hora_saida,total,valor_pago")
        .eq("id", id)
        .maybeSingle();
      if (error || !r) return setErro(error?.message ?? "Reserva não encontrada.");
      const [im, hs, mod] = await Promise.all([
        db.from("ch_listings").select("name,guia,max_guests,hora_entrada_padrao,hora_saida_padrao,politica_id").eq("id", r.listing_id).maybeSingle(),
        db.from("ch_reserva_hospedes").select("nome,documento,principal").eq("booking_id", id).order("created_at"),
        db.from("ch_contrato_modelo").select("locador_nome,locador_documento,locador_endereco,cidade_foro,clausulas").maybeSingle(),
      ]);
      const l = im.data as { name: string; guia: { endereco?: string; regras?: string } | null; max_guests: number | null; hora_entrada_padrao: string; hora_saida_padrao: string; politica_id: string | null } | null;
      if (!l) return setErro("Imóvel da reserva não encontrado.");
      let politica: DadosContrato["politica"] = null;
      const pq = l.politica_id ? db.from("politicas_cancelamento").select("nome,regras").eq("id", l.politica_id) : db.from("politicas_cancelamento").select("nome,regras").eq("padrao", true);
      const { data: pol } = await pq.limit(1).maybeSingle();
      if (pol) politica = pol as DadosContrato["politica"];
      const modelo = (mod.data as ModeloContrato | null) ?? { locador_nome: null, locador_documento: null, locador_endereco: null, cidade_foro: null, clausulas: null };
      const dados: DadosContrato = {
        reserva: { ...(r as DadosContrato["reserva"]), total: r.total == null ? null : Number(r.total), valor_pago: Number(r.valor_pago ?? 0) },
        imovel: { name: l.name, endereco: l.guia?.endereco ?? null, regras: l.guia?.regras ?? null, max_guests: l.max_guests, hora_entrada_padrao: l.hora_entrada_padrao, hora_saida_padrao: l.hora_saida_padrao },
        acompanhantes: ((hs.data ?? []) as { nome: string; documento: string | null; principal: boolean }[]).filter((h) => !h.principal),
        politica,
      };
      setCidade(modelo.cidade_foro?.trim() || "");
      setC(montarContrato(dados, modelo));
    })();
  }, [id]);

  if (erro) return <main className="mx-auto max-w-3xl px-4 py-10 text-sm text-destructive">{erro}</main>;
  if (!c) return <div className="flex justify-center py-24 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <style>{`@media print { body * { visibility: hidden !important; } .contrato-print, .contrato-print * { visibility: visible !important; } .contrato-print { position: absolute; inset: 0; padding: 0 12mm; } @page { size: A4; margin: 18mm 0; } }`}</style>
      <div className="mb-4 flex items-center justify-between">
        <Link to="/reservas/hospedes" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Voltar</Link>
        <Button size="sm" className="gap-1.5" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir ou salvar em PDF</Button>
      </div>
      <article className="contrato-print rounded-xl border border-border bg-white px-8 py-10 text-[13.5px] leading-relaxed text-[#1A201E] shadow-sm print:border-0 print:shadow-none">
        <h1 className="mb-6 text-center font-serif text-2xl font-semibold uppercase tracking-wide">{c.titulo}</h1>
        <p className="mb-2"><b>LOCADOR:</b> {c.partes.locador}.</p>
        <p className="mb-6"><b>LOCATÁRIO:</b> {c.partes.locatario}.</p>
        <p className="mb-4">As partes acima identificadas celebram o presente contrato de locação por temporada, que se rege pelas cláusulas a seguir.</p>
        {c.clausulas.map((t, i) => (
          <p key={i} className="mb-3 whitespace-pre-line text-justify">{t}</p>
        ))}
        <p className="mt-8">{cidade || "_______________"}, {hojeBR()}.</p>
        <div className="mt-14 grid grid-cols-2 gap-10 text-center text-xs">
          <div className="border-t border-[#1A201E] pt-2">LOCADOR</div>
          <div className="border-t border-[#1A201E] pt-2">LOCATÁRIO</div>
        </div>
      </article>
    </main>
  );
}
