# Anjo Host — app único

Um só app com todos os módulos da operação:

| Módulo | Caminho |
|---|---|
| Reservas | `/reservas` |
| Limpezas | `/limpezas` |
| CRM de Captação | `/crm` |
| Inventário | `/inventario` |
| Equipe e RH | `/rh` |
| Portal do Proprietário | `/proprietario` |
| Comissões | `/comissoes` |
| Operação Dia e Noite | `/operacao` |
| Atendimento | `/atendimento` |

## Como está montado
- TanStack Start (mesmo modelo dos apps Lovable). Cada módulo fica em `src/modules/<módulo>` e as telas em `src/routes/<módulo>`.
- A barra no topo (`src/components/ModuleBar.tsx`) troca de módulo; a página inicial `/` lista todos.
- Banco único: `supabase/migrations/0001_banco_unico.sql` cria as 72 tabelas, enums, chaves e papéis num banco novo e vazio. Nenhum dado foi copiado.
- Um login vale para todos os módulos (mesmo banco, mesma sessão).
- APIs entre módulos: ficam em `/api/<módulo>/public/v1/...` no mesmo endereço. O endereço é `APP_URL` (`src/lib/app-url.ts`).
- Integrações externas desligadas por enquanto (PMS e channel manager anteriores, WhatsApp/Z-API, Google Sheets). O channel manager agora é a Channex, pelo módulo Reservas.

## Pendências
- `supabase/migrations/0002_funcoes.sql` lista as funções de negócio (RPC) dos apps antigos. O código delas está nos bancos antigos do Lovable Cloud e precisa ser copiado de lá.
- Dados da empresa nos contratos do CRM: CNPJ, CRECI-J e sede da Anjo Host (hoje marcados como "a definir").
- Variáveis de ambiente: veja `.env.example`.

## Rodar
```
npm install
npm run dev
```
