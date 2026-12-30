import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { configurarLocal, type Idioma, type Moeda, type Pais } from "@/lib/i18n";

export type Bloco = "operacao" | "comercial" | "gestao" | "financeiro" | "ia";

export const BLOCOS: { id: Bloco; label: string; descricao: string }[] = [
  { id: "operacao", label: "Operação", descricao: "Reservas, limpezas, operação, check-in, atendimento, inventário e portal do proprietário" },
  { id: "comercial", label: "Comercial", descricao: "CRM de captação e comissões" },
  { id: "gestao", label: "Gestão", descricao: "Equipe e RH" },
  { id: "financeiro", label: "Financeiro", descricao: "Resultado, taxas, repasses e despesas" },
  { id: "ia", label: "IA", descricao: "Agentes de IA: respostas, preços, ocorrências e anúncio" },
];

export type Acesso = {
  cliente_id: string | null;
  cliente_nome: string | null;
  master: boolean;
  papel: "admin" | "membro" | null;
  plano?: Cliente["plano"] | null;
  tipo?: Cliente["tipo"];
  idioma?: Idioma;
  moeda?: Moeda;
  fuso?: string;
  pais?: Pais;
  blocos: Bloco[];
};

export type Cliente = {
  id: string;
  nome: string;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  cidade: string | null;
  plano: "basico" | "completo" | "personalizado" | "interno";
  tipo: "temporada" | "hotel";
  blocos: Bloco[];
  ativo: boolean;
  observacoes: string | null;
  mensalidade: number;
  dia_vencimento: number;
  idioma: Idioma;
  moeda: Moeda;
  fuso: string;
  pais: Pais;
  created_at: string;
};

// tabelas novas ainda nao estao nos tipos gerados
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const sb = supabase as any;

const VAZIO: Acesso = { cliente_id: null, cliente_nome: null, master: false, papel: null, blocos: [] };
let cache: Promise<Acesso> | null = null;

export function carregarAcesso(force = false): Promise<Acesso> {
  if (!cache || force) {
    cache = (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return VAZIO;
      const { data, error } = await sb.rpc("meu_acesso");
      if (error || !data) return VAZIO;
      const a = { ...VAZIO, ...(data as Acesso), blocos: ((data as Acesso).blocos ?? []) as Bloco[] };
      configurarLocal(a);
      return a;
    })();
  }
  return cache;
}

export function limparAcesso() {
  cache = null;
}

/** Acesso da pessoa no cliente atual (blocos liberados, papel, master). */
export function useAcesso() {
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  useEffect(() => {
    let vivo = true;
    void carregarAcesso().then((a) => vivo && setAcesso(a));
    return () => {
      vivo = false;
    };
  }, []);
  return acesso;
}

export async function listarClientes(): Promise<Cliente[]> {
  const { data, error } = await sb.from("ah_clientes").select("*").order("nome");
  if (error) throw new Error(error.message);
  return (data ?? []) as Cliente[];
}

export async function trocarCliente(id: string, destino = "/") {
  const { error } = await sb.rpc("trocar_cliente", { _cliente: id });
  if (error) throw new Error(error.message);
  limparAcesso();
  window.location.assign(destino);
}

export function blocoLabel(b: string) {
  return BLOCOS.find((x) => x.id === b)?.label ?? b;
}

export const TODOS_BLOCOS: Bloco[] = ["operacao", "comercial", "gestao", "financeiro", "ia"];

/** Blocos de cada plano (o banco aplica a mesma regra). Personalizado: escolhidos a mao. */
export const BLOCOS_DO_PLANO: Partial<Record<Cliente["plano"], Bloco[]>> = {
  basico: ["operacao", "financeiro", "ia"], // Essencial: channel manager, preços, IA de atendimento, faxinas, manutenção e financeiro
  completo: TODOS_BLOCOS,
  interno: TODOS_BLOCOS,
};

export const PLANOS: Record<Cliente["plano"], string> = {
  basico: "Essencial",
  completo: "Operação",
  personalizado: "Personalizado",
  interno: "Interno",
};
