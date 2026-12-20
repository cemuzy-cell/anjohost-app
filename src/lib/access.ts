import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Bloco = "operacao" | "comercial" | "gestao" | "financeiro";

export const BLOCOS: { id: Bloco; label: string; descricao: string }[] = [
  { id: "operacao", label: "Operação", descricao: "Reservas, limpezas, operação, atendimento e inventário" },
  { id: "comercial", label: "Comercial", descricao: "CRM de captação, comissões e portal do proprietário" },
  { id: "gestao", label: "Gestão", descricao: "Equipe e RH" },
  { id: "financeiro", label: "Financeiro", descricao: "Resultado, taxas, repasses e despesas" },
];

export type Acesso = {
  cliente_id: string | null;
  cliente_nome: string | null;
  master: boolean;
  papel: "admin" | "membro" | null;
  blocos: Bloco[];
};

export type Cliente = {
  id: string;
  nome: string;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  cidade: string | null;
  plano: "essencial" | "operacao" | "personalizado" | "interno";
  blocos: Bloco[];
  ativo: boolean;
  observacoes: string | null;
  mensalidade: number;
  dia_vencimento: number;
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
      return { ...VAZIO, ...(data as Acesso), blocos: ((data as Acesso).blocos ?? []) as Bloco[] };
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

export const PLANOS: Record<Cliente["plano"], string> = {
  essencial: "Essencial",
  operacao: "Operação",
  personalizado: "Personalizado",
  interno: "Interno",
};
