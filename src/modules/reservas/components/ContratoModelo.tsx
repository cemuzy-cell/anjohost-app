import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Cartao } from "@/modules/reservas/components/ReservasNav";
import { db } from "@/modules/reservas/lib/db";
import { CAMPOS_DISPONIVEIS, CLAUSULAS_PADRAO, type ModeloContrato } from "@/modules/reservas/lib/contrato-reserva";

const VAZIO: ModeloContrato = { locador_nome: "", locador_documento: "", locador_endereco: "", cidade_foro: "", clausulas: "" };

/** Dados do locador e cláusulas do contrato de reserva direta (um modelo por cliente). */
export function ContratoModelo() {
  const [m, setM] = useState<ModeloContrato | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data, error } = await db.from("ch_contrato_modelo").select("locador_nome,locador_documento,locador_endereco,cidade_foro,clausulas").maybeSingle();
      if (error) toast.error(error.message);
      setM({ ...VAZIO, ...((data as ModeloContrato | null) ?? {}) });
    })();
  }, []);

  async function salvar() {
    if (!m) return;
    setSalvando(true);
    const { error } = await db.from("ch_contrato_modelo").upsert({ ...m, clausulas: m.clausulas?.trim() ? m.clausulas : null, atualizado_em: new Date().toISOString() });
    setSalvando(false);
    if (error) toast.error(error.message);
    else toast.success("Modelo salvo");
  }

  if (!m) return <div className="flex justify-center py-16 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  const set = (p: Partial<ModeloContrato>) => setM({ ...m, ...p });

  return (
    <Cartao titulo="Contrato de reserva direta" acao={<Button size="sm" disabled={salvando} onClick={() => void salvar()}>{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}</Button>}>
      <div className="space-y-4 px-5 py-4">
        <p className="text-sm text-muted-foreground">
          Locação por temporada (Lei 8.245/1991, arts. 48 a 50). Abra qualquer reserva e use "Contrato" para gerar o documento com os dados do hóspede, das datas, dos acompanhantes, do valor e da política de cancelamento, pronto para imprimir ou salvar em PDF e assinar.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Locador (nome ou razão social)"><Input value={m.locador_nome ?? ""} onChange={(e) => set({ locador_nome: e.target.value })} placeholder="quem aluga o imóvel" /></Campo>
          <Campo label="CPF ou CNPJ do locador"><Input value={m.locador_documento ?? ""} onChange={(e) => set({ locador_documento: e.target.value })} /></Campo>
          <Campo label="Endereço do locador"><Input value={m.locador_endereco ?? ""} onChange={(e) => set({ locador_endereco: e.target.value })} /></Campo>
          <Campo label="Cidade do foro"><Input value={m.cidade_foro ?? ""} onChange={(e) => set({ cidade_foro: e.target.value })} placeholder="ex.: Rio de Janeiro/RJ" /></Campo>
        </div>
        <Campo label="Cláusulas (vazio = modelo padrão)">
          <Textarea rows={14} value={m.clausulas ?? ""} onChange={(e) => set({ clausulas: e.target.value })} placeholder={CLAUSULAS_PADRAO.slice(0, 400) + "…"} className="font-mono text-xs" />
        </Campo>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => set({ clausulas: CLAUSULAS_PADRAO })}>Copiar o modelo padrão para editar</Button>
          <p className="text-xs text-muted-foreground">Separe as cláusulas com uma linha em branco. Campos: {CAMPOS_DISPONIVEIS.map((c) => `{${c}}`).join(" ")}</p>
        </div>
        <p className="text-xs text-muted-foreground">Modelo de referência. Revise com um advogado antes de usar.</p>
      </div>
    </Cartao>
  );
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-[13px]">{label}</Label>{children}</div>;
}
