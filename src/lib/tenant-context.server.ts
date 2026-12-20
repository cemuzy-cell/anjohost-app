// Cliente (inquilino) da requisicao atual no servidor. O middleware de login guarda o cliente aqui,
// e o cliente de servico do Supabase manda no cabecalho x-cliente-id para o banco preencher cliente_id.
import { AsyncLocalStorage } from "node:async_hooks";

type Store = { clienteId: string | null };
export const tenantStore = new AsyncLocalStorage<Store>();

export function clienteDaRequisicao(): string | null {
  return tenantStore.getStore()?.clienteId ?? null;
}

type AdminLike = {
  from: (t: string) => { select: (c: string) => { eq: (k: string, v: unknown) => PromiseLike<{ data: unknown; error: unknown }> } };
};

/** Ids das pessoas da equipe do cliente atual (vazio se a requisicao nao tiver cliente). */
export async function idsDaEquipe(admin: unknown): Promise<Set<string>> {
  const c = clienteDaRequisicao();
  if (!c) return new Set();
  const { data } = await (admin as AdminLike).from("ah_membros").select("user_id").eq("cliente_id", c);
  return new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id));
}

/** listUsers do Supabase, mas so com a equipe do cliente atual. */
export async function listarUsuariosDoCliente<R extends { data: { users: { id: string }[] } | null; error: unknown }>(
  admin: { auth: { admin: { listUsers: (p?: { page?: number; perPage?: number }) => Promise<R> } } },
  params?: { page?: number; perPage?: number },
): Promise<R> {
  const r = await admin.auth.admin.listUsers(params);
  if (r.error || !r.data) return r;
  const ids = await idsDaEquipe(admin);
  r.data.users = r.data.users.filter((u) => ids.has(u.id));
  return r;
}
