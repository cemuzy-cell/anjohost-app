import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink, FileDown } from "lucide-react";
import { supabase } from "@/modules/crm/integrations/supabase/client";
import { Button } from "@/modules/crm/components/ui/button";
import { Input } from "@/modules/crm/components/ui/input";
import { Label } from "@/modules/crm/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/modules/crm/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/modules/crm/components/ui/tabs";
import { PLANOS, autorizacaoVenda, contratoTemporada, type Plano, type TemporadaDados, type VendaDados } from "@/modules/crm/lib/contratos";
import { baixar, gerarPdf } from "@/modules/crm/lib/contratos-pdf";
import logo from "@/assets/anjohost-logo.svg";
import assinatura from "@/modules/crm/assets/assinatura-carlos.png";
import propostaPdf from "@/modules/crm/assets/proposta-comercial-suhcasa.pdf.asset.json";
import propostaCapa from "@/modules/crm/assets/proposta-capa.jpg.asset.json";

export const Route = createFileRoute("/crm/_authenticated/contratos")({
  head: () => ({
    meta: [
      { title: "Contratos — Anjo Host CRM" },
      { name: "description", content: "Preenchimento automático de contratos de administração por temporada e autorização de venda." },
      { property: "og:title", content: "Contratos — Anjo Host CRM" },
      { property: "og:description", content: "Gere contratos Anjo Host em PDF a partir dos leads e anúncios." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContratosPage,
});

const hoje = () => new Date().toISOString().slice(0, 10);

function Campo({ label, value, onChange, placeholder, type }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function TipoPessoa({ pj, onChange }: { pj?: boolean | undefined; onChange: (pj: boolean) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>Proprietário é</Label>
      <Select value={pj ? "pj" : "pf"} onValueChange={(x) => onChange(x === "pj")}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="pf">Pessoa física (CPF)</SelectItem><SelectItem value="pj">Empresa (CNPJ)</SelectItem></SelectContent>
      </Select>
    </div>
  );
}

function ContratosPage() {
  const [t, setT] = useState<TemporadaDados>({ plano: "20", nome: "", email: "", rg: "", cpf: "", endereco: "", imovel: "", vigenciaAte: "31/03/2027", pagamento: "", data: hoje() });
  const [vd, setVd] = useState<VendaDados>({ nome: "", estadoCivil: "", rg: "", rgOrgao: "", cpf: "", email: "", residencia: "", imovel: "", matricula: "", iptu: "", preco: "", comissao: "5", prazo: "90", data: hoje() });
  const [gerando, setGerando] = useState(false);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const { data: anuncios = [] } = useQuery({
    queryKey: ["anuncios-contrato"],
    queryFn: async () => {
      const { data, error } = await supabase.from("anuncios").select("id, titulo, endereco, bairro, valor").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const lead = (id: string) => leads.find((l) => l.id === id);
  const anuncio = (id: string) => anuncios.find((a) => a.id === id);
  const enderecoAnuncio = (a: { endereco: string | null; bairro: string; titulo: string }) => [a.endereco || a.titulo, a.bairro, "Rio de Janeiro/RJ"].filter(Boolean).join(" – ");

  async function gerar(tipo: "temporada" | "venda") {
    setGerando(true);
    try {
      const doc = tipo === "temporada" ? contratoTemporada(t) : autorizacaoVenda(vd);
      baixar(await gerarPdf(doc, logo, assinatura), doc.arquivo);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao gerar PDF");
    } finally {
      setGerando(false);
    }
  }

  const PuxarLead = ({ onPick }: { onPick: (id: string) => void }) => (
    <Select onValueChange={onPick}>
      <SelectTrigger><SelectValue placeholder="Puxar dados de um lead..." /></SelectTrigger>
      <SelectContent>{leads.map((l) => <SelectItem key={l.id} value={l.id}>{l.proprietario} · {l.bairro}</SelectItem>)}</SelectContent>
    </Select>
  );
  const PuxarAnuncio = ({ onPick }: { onPick: (id: string) => void }) => (
    <Select onValueChange={onPick}>
      <SelectTrigger><SelectValue placeholder="Puxar imóvel de um anúncio..." /></SelectTrigger>
      <SelectContent>{anuncios.map((a) => <SelectItem key={a.id} value={a.id}>{a.titulo} · {a.bairro}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex shrink-0 items-center gap-4 border-b bg-sidebar px-6 py-4 text-sidebar-foreground">
        <img src={logo} alt="Anjo Host" className="object-contain w-24" />
        <h1 className="text-xl font-semibold">Contratos</h1>
        <Button asChild variant="ghost" className="ml-auto text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground">
          <Link to="/crm/leads"><ArrowLeft className="h-4 w-4" /> Voltar aos leads</Link>
        </Button>
      </header>

      <div className="flex-1 overflow-y-scroll">
      <main className="mx-auto max-w-3xl p-6">
        <Tabs defaultValue="temporada">
          <TabsList className="mb-6">
            <TabsTrigger value="temporada">Administração temporada</TabsTrigger>
            <TabsTrigger value="venda">Autorização de venda</TabsTrigger>
            <TabsTrigger value="proposta">Proposta comercial</TabsTrigger>
          </TabsList>

          <TabsContent value="temporada" className="space-y-6">
            <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
              <PuxarLead onPick={(id) => { const l = lead(id); if (l) setT((s) => ({ ...s, nome: l.proprietario, imovel: s.imovel || l.bairro })); }} />
              <PuxarAnuncio onPick={(id) => { const a = anuncio(id); if (a) setT((s) => ({ ...s, imovel: enderecoAnuncio(a) })); }} />
            </div>
            <TipoPessoa pj={t.pj} onChange={(pj) => setT({ ...t, pj })} />
            <div className="space-y-1.5">
              <Label>Plano</Label>
              <Select value={t.plano} onValueChange={(p) => setT({ ...t, plano: p as Plano })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PLANOS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label={t.pj ? "Razão social" : "Nome do proprietário"} value={t.nome} onChange={(nome) => setT({ ...t, nome })} />
              <Campo label="E-mail" value={t.email} onChange={(email) => setT({ ...t, email })} />
              {t.pj ? <>
                <Campo label="CNPJ" value={t.cpf} onChange={(cpf) => setT({ ...t, cpf })} />
                <Campo label="Representante legal" value={t.representante ?? ""} onChange={(representante) => setT({ ...t, representante })} />
                <Campo label="CPF do representante" value={t.repCpf ?? ""} onChange={(repCpf) => setT({ ...t, repCpf })} />
              </> : <>
                <Campo label="RG" value={t.rg} onChange={(rg) => setT({ ...t, rg })} />
                <Campo label="CPF" value={t.cpf} onChange={(cpf) => setT({ ...t, cpf })} />
              </>}
            </div>
            <Campo label={t.pj ? "Endereço da sede" : "Endereço do proprietário"} value={t.endereco} onChange={(endereco) => setT({ ...t, endereco })} />
            <Campo label="Imóvel administrado" placeholder="Rua Barata Ribeiro, 96, apto. 207 – Copacabana – Rio de Janeiro/RJ" value={t.imovel} onChange={(imovel) => setT({ ...t, imovel })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Conta bancária ou chave PIX" placeholder="Chave PIX (CPF): ..." value={t.pagamento} onChange={(pagamento) => setT({ ...t, pagamento })} />
              {t.plano === "15" || t.plano === "20"
                ? <Campo label="Vigência até" value={t.vigenciaAte} onChange={(vigenciaAte) => setT({ ...t, vigenciaAte })} />
                : <p className="self-end text-sm text-muted-foreground">Prazo de 90 dias, sem multa de rescisão.</p>}
              <Campo label="Data da assinatura" type="date" value={t.data} onChange={(data) => setT({ ...t, data })} />
            </div>
            <Button onClick={() => gerar("temporada")} disabled={gerando}><FileDown className="h-4 w-4" /> {gerando ? "Gerando..." : "Gerar PDF"}</Button>
          </TabsContent>

          <TabsContent value="venda" className="space-y-6">
            <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2">
              <PuxarLead onPick={(id) => { const l = lead(id); if (l) setVd((s) => ({ ...s, nome: l.proprietario, imovel: s.imovel || l.bairro })); }} />
              <PuxarAnuncio onPick={(id) => { const a = anuncio(id); if (a) setVd((s) => ({ ...s, imovel: enderecoAnuncio(a), preco: a.valor ? String(a.valor).replace(".", ",") : s.preco })); }} />
            </div>
            <TipoPessoa pj={vd.pj} onChange={(pj) => setVd({ ...vd, pj })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label={vd.pj ? "Razão social" : "Nome do proprietário"} value={vd.nome} onChange={(nome) => setVd({ ...vd, nome })} />
              {vd.pj ? <>
                <Campo label="CNPJ" value={vd.cpf} onChange={(cpf) => setVd({ ...vd, cpf })} />
                <Campo label="Representante legal" value={vd.representante ?? ""} onChange={(representante) => setVd({ ...vd, representante })} />
                <Campo label="CPF do representante" value={vd.repCpf ?? ""} onChange={(repCpf) => setVd({ ...vd, repCpf })} />
              </> : <>
                <Campo label="Estado civil" placeholder="divorciada" value={vd.estadoCivil} onChange={(estadoCivil) => setVd({ ...vd, estadoCivil })} />
                <Campo label="RG" value={vd.rg} onChange={(rg) => setVd({ ...vd, rg })} />
                <Campo label="Órgão expedidor" placeholder="DETRAN/RJ" value={vd.rgOrgao} onChange={(rgOrgao) => setVd({ ...vd, rgOrgao })} />
                <Campo label="CPF" value={vd.cpf} onChange={(cpf) => setVd({ ...vd, cpf })} />
              </>}
              <Campo label="E-mail" value={vd.email} onChange={(email) => setVd({ ...vd, email })} />
            </div>
            <Campo label={vd.pj ? "Endereço da sede" : "Endereço de residência"} value={vd.residencia} onChange={(residencia) => setVd({ ...vd, residencia })} />
            <Campo label="Endereço do imóvel à venda" value={vd.imovel} onChange={(imovel) => setVd({ ...vd, imovel })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Matrícula" placeholder="5.291, do 7º Ofício do Registro de Imóveis da Capital/RJ" value={vd.matricula} onChange={(matricula) => setVd({ ...vd, matricula })} />
              <Campo label="Inscrição de IPTU" value={vd.iptu} onChange={(iptu) => setVd({ ...vd, iptu })} />
              <Campo label="Preço de venda (R$)" placeholder="280000" value={vd.preco} onChange={(preco) => setVd({ ...vd, preco })} />
              <Campo label="Comissão (%)" value={vd.comissao} onChange={(comissao) => setVd({ ...vd, comissao })} />
              <Campo label="Prazo (dias)" value={vd.prazo} onChange={(prazo) => setVd({ ...vd, prazo })} />
              <Campo label="Data da assinatura" type="date" value={vd.data} onChange={(data) => setVd({ ...vd, data })} />
            </div>
            <Button onClick={() => gerar("venda")} disabled={gerando}><FileDown className="h-4 w-4" /> {gerando ? "Gerando..." : "Gerar PDF"}</Button>
          </TabsContent>

          <TabsContent value="proposta" className="space-y-6">
            <div className="grid gap-6 rounded-xl border bg-card p-6 sm:grid-cols-[220px_1fr]">
              <a href={propostaPdf.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border shadow-sm">
                <img src={propostaCapa.url} alt="Capa da proposta comercial Anjo Host" className="w-full" />
              </a>
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold">Proposta comercial Anjo Host</h2>
                  <p className="text-sm text-muted-foreground">Versão atualizada · 5 páginas · administração por temporada, locação convencional e compra e venda.</p>
                </div>
                <ul className="space-y-1 text-sm">
                  <li><span className="font-semibold text-primary">25%</span> Temporada — 90 dias, sem multa de distrato</li>
                  <li><span className="font-semibold text-primary">20%</span> Temporada — até 03/2027, Ano Novo e Carnaval liberados</li>
                  <li><span className="font-semibold text-primary">10%</span> Locação convencional</li>
                  <li><span className="font-semibold text-primary">5%</span> Compra e venda</li>
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <a href={propostaPdf.url} download="proposta-comercial-suhcasa.pdf"><FileDown className="h-4 w-4" /> Baixar PDF</a>
                  </Button>
                  <Button asChild variant="outline">
                    <a href={propostaPdf.url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Abrir</a>
                  </Button>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </main>
      </div>
    </div>
  );
}
