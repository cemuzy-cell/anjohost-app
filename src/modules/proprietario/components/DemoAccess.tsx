import { APP_URL } from "@/lib/app-url";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, ExternalLink, Plus } from "lucide-react";
import { Button } from "@/modules/proprietario/components/ui/button";
import { Input } from "@/modules/proprietario/components/ui/input";
import { Label } from "@/modules/proprietario/components/ui/label";
import { toast } from "sonner";

export function DemoAccess() {
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  function create(e: React.FormEvent) {
    e.preventDefault();
    const url = new URL("/proprietario/demo", `${APP_URL}/proprietario`);
    url.searchParams.set("nome", name.trim());
    setLink(url.toString());
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); toast.success("Link demo copiado"); }
    catch { toast.error("Selecione o link abaixo para copiar."); }
  }
  return <section className="max-w-2xl space-y-5 py-5">
    <h2 className="text-xl font-semibold">Criar acesso de demonstração</h2>
    <p className="text-sm text-muted-foreground">O convidado abre o link sem senha e vê somente apartamentos, reservas e valores fictícios. Este acesso não cria uma conta de proprietário nem permite consultar dados reais.</p>
    <form onSubmit={create} className="space-y-4">
      <div className="space-y-2"><Label htmlFor="demo-invite-name">Nome do convidado</Label><Input id="demo-invite-name" value={name} onChange={e => setName(e.target.value)} maxLength={80} required placeholder="Nome para a demonstração" /></div>
      <Button type="submit"><Plus />Criar acesso demo</Button>
    </form>
    {link && <div className="space-y-3 border-t pt-5"><Label htmlFor="demo-invite-link">Link para compartilhar</Label><Input id="demo-invite-link" value={link} readOnly onFocus={e => e.target.select()} /><div className="flex flex-wrap gap-3"><Button variant="outline" onClick={copy}><Copy />Copiar link</Button><Button asChild variant="outline"><Link to="/proprietario/demo" search={{ nome: name.trim() }} target="_blank">Abrir demonstração<ExternalLink /></Link></Button></div><p className="text-xs text-muted-foreground">Link público de demonstração; não contém senha nem dados da sua conta. Disponível no site após publicar.</p></div>}
  </section>;
}