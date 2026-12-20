# Anjo Host — app único

Um só app com os módulos que antes eram apps separados no Lovable:

| Módulo | Caminho | App de origem |
|---|---|---|
| Limpezas | `/limpezas` | aahost |
| CRM de Captação | `/crm` | suhcasacap |
| Inventário | `/inventario` | suhcasamemo |
| Equipe e RH | `/rh` | rhsuhcasa |
| Portal do Proprietário | `/proprietario` | suhinvesthub |
| Comissões | `/comissoes` | suh-casa-commission-compass |
| Operação Dia e Noite | `/operacao` | suhworkdaynight |
| Atendimento | `/atendimento` | talkguest |

## Como está montado
- TanStack Start (mesmo modelo dos apps Lovable). Cada módulo fica em `src/modules/<módulo>` e as telas em `src/routes/<módulo>`.
- A barra no topo (`src/components/ModuleBar.tsx`) troca de módulo; a página inicial `/` lista todos.
- Banco único: `supabase/migrations/0001_banco_unico.sql` cria as 72 tabelas, enums, chaves e papéis num banco novo e vazio. Nenhum dado foi copiado.
- Um login vale para todos os módulos (mesmo banco, mesma sessão).
- APIs entre módulos: ficam em `/api/<módulo>/public/v1/...` no mesmo endereço. O endereço é `APP_URL` (`src/lib/app-url.ts`).
- Integrações externas desligadas por enquanto (Guesty, Stays, WhatsApp/Z-API, Google Sheets): as rotas de webhook e sincronização não foram trazidas.

## Pendências
- `supabase/migrations/0002_funcoes.sql` lista as funções de negócio (RPC) dos apps antigos. O código delas está nos bancos antigos do Lovable Cloud e precisa ser copiado de lá.
- Dados da empresa nos contratos do CRM: CNPJ, CRECI-J e sede da Anjo Host (hoje marcados como "a definir").
- Variáveis de ambiente: veja `.env.example`.

## Rodar
```
npm install
npm run dev
```
