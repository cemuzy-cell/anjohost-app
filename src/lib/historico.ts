import { supabase } from "@/integrations/supabase/client";

/** Registra um evento no historico de uso (best-effort: nunca trava a tela). */
export async function registrarUso(acao: string, detalhe: Record<string, unknown> = {}) {
  try {
    const { data } = await supabase.auth.getSession();
    const u = data.session?.user;
    if (!u) return;
    const agente = typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null;
    await supabase.from("ah_historico" as never).insert({ user_id: u.id, email: u.email, acao, detalhe, agente } as never);
  } catch {
    /* sem historico nao e motivo para travar o uso */
  }
}

const ultimaTela = new Map<string, number>();

/** Tela aberta (no maximo 1 registro por tela a cada 10 minutos). */
export function registrarTela(caminho: string) {
  const agora = Date.now();
  const antes = ultimaTela.get(caminho) ?? 0;
  if (agora - antes < 10 * 60_000) return;
  ultimaTela.set(caminho, agora);
  void registrarUso("tela", { caminho });
}

/** Caminhos que nao exigem os dois fatores (entrada, recuperacao de senha, guia do hospede, APIs). */
export function caminhoLivre(caminho: string) {
  return (
    caminho.startsWith("/login") ||
    caminho.startsWith("/redefinir-senha") ||
    caminho.startsWith("/dois-fatores") ||
    caminho.startsWith("/h/") ||
    caminho.startsWith("/api/") ||
    /^\/[a-z]+\/auth/.test(caminho)
  );
}

/** Situacao dos dois fatores da sessao atual. */
export async function situacaoDoisFatores(): Promise<"sem-sessao" | "ok" | "verificar" | "cadastrar"> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return "sem-sessao";
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return "ok"; // falha do servico de autenticacao nao bloqueia o uso
  if (data.currentLevel === "aal2") return "ok";
  if (data.nextLevel === "aal2") return "verificar";
  return "cadastrar";
}
