import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Building2, X } from "lucide-react";
import { listarStays, fotosStays } from "@/modules/inventario/lib/stays.functions";
import { listarGuesty, fotosGuesty } from "@/modules/inventario/lib/guesty.functions";
import { Button } from "@/modules/inventario/components/ui/button";
import { Input } from "@/modules/inventario/components/ui/input";

type Anuncio = { id: string; codigo: string; nome: string; titulo: string };
type Fonte = "stays" | "guesty";
const NOMES: Record<Fonte, string> = { stays: "Stays", guesty: "Guesty" };
const cache: Partial<Record<Fonte, Anuncio[]>> = {};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function StaysImport(props: { apelido: string; onFotos: (f: string[]) => Promise<void>; disabled?: boolean }) {
  return <ImportarAnuncios fonte="stays" {...props} />;
}

export function GuestyImport(props: { apelido: string; onFotos: (f: string[]) => Promise<void>; disabled?: boolean }) {
  return <ImportarAnuncios fonte="guesty" {...props} />;
}

function ImportarAnuncios({
  fonte,
  apelido,
  onFotos,
  disabled,
}: {
  fonte: Fonte;
  apelido: string;
  onFotos: (f: string[]) => Promise<void>;
  disabled?: boolean;
}) {
  const nome = NOMES[fonte];
  const listar = useServerFn(fonte === "stays" ? listarStays : listarGuesty);
  const buscarFotos = useServerFn(fonte === "stays" ? fotosStays : fotosGuesty);
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<Anuncio[]>([]);
  const [busca, setBusca] = useState(apelido);
  const [carregando, setCarregando] = useState(false);

  async function abrir() {
    setAberto(true);
    const c = cache[fonte];
    if (c) return setLista(c);
    setCarregando(true);
    try {
      const r = await listar();
      if (r.erro) toast.error(r.erro.endsWith("não configurada") ? `Conexão com a ${nome} ainda não configurada` : `${nome}: ${r.erro}`);
      if (r.anuncios.length) cache[fonte] = r.anuncios;
      setLista(r.anuncios);
    } catch {
      toast.error(`Não foi possível falar com a ${nome}`);
    }
    setCarregando(false);
  }

  async function importar(a: Anuncio) {
    setCarregando(true);
    try {
      const r = await buscarFotos({ data: { id: a.id } });
      if (!r.fotos.length) toast.error(r.erro ?? "Esse anúncio não tem fotos");
      else {
        await onFotos(r.fotos);
        setAberto(false);
      }
    } catch {
      toast.error("Falha ao importar fotos");
    }
    setCarregando(false);
  }

  const q = norm(busca.trim());
  const filtrados = lista.filter((a) => !q || norm(`${a.codigo} ${a.nome} ${a.titulo}`).includes(q)).slice(0, 30);

  if (!aberto)
    return (
      <Button variant="outline" onClick={abrir} disabled={disabled}>
        <Building2 className="h-4 w-4" /> Importar da {nome}
      </Button>
    );

  return (
    <div className="w-full rounded-xl border bg-background p-3 sm:basis-full">
      <div className="mb-2 flex items-center gap-2">
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={`Buscar anúncio na ${nome}`} autoFocus />
        <Button variant="ghost" size="icon" onClick={() => setAberto(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      {carregando ? (
        <p className="p-2 text-sm text-muted-foreground">Carregando…</p>
      ) : filtrados.length === 0 ? (
        <p className="p-2 text-sm text-muted-foreground">Nenhum anúncio encontrado.</p>
      ) : (
        <ul className="max-h-72 divide-y overflow-auto">
          {filtrados.map((a) => (
            <li key={a.id}>
              <button onClick={() => importar(a)} className="w-full p-2 text-left text-sm hover:bg-accent">
                <span className="font-medium">{a.nome || a.titulo}</span>{" "}
                <span className="text-muted-foreground">· {a.codigo}</span>
                {a.nome && a.titulo && <span className="block text-xs text-muted-foreground">{a.titulo}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
