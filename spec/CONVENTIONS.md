# Convenções Globais

## Locale e formatação

- Moeda: **BRL**, `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`
- Datas na UI: preferir `pt-BR`; no banco/API para `MonthEntry.date`: string **`YYYY-MM-DD`**
- `firstPaymentDate` em parcelas: string parseável por `new Date()` (ISO ou compatível)
- Ícones: emojis Unicode na navegação e UI

## API

- Prefixo: `/api`
- **Auth:** header `Authorization: Bearer <supabase_access_token>` em todas as rotas exceto `GET /health`
- JSON request/response; `Content-Type: application/json`
- DELETE bem-sucedido: **204** sem body
- Erros: `{ error: string }`; **401** → frontend faz logout
- 500 pode incluir `message` em `NODE_ENV=development`

## Frontend

- **Sem React Router** — navegação por `useState('currentPage')` em `App.tsx`
- **Sem biblioteca de estado global** — cada página gerencia loading/error/data
- API via hook `useApi()` em `hooks/useApi.ts` — não chamar `fetch` direto nas páginas
- Tipos em `frontend/src/types.ts` — manter sincronizado com respostas reais da API
- Modal: `FormModal` de `components/Modal.tsx` com `useModalFlow()`; sucesso (check verde + “Salvo”) e erro aparecem no próprio modal
- Confirmação: `useConfirm()` de `components/ConfirmDialog.tsx` (`confirmDelete()` e `chooseAction()`, que executam a ação no diálogo)
- Feedback fora de modal: `useToast()` de `components/ToastProvider.tsx` — não usar `alert()` / `window.confirm`
- Erros de carregamento: mensagem inline `.error-message`

## CSS

- Um arquivo global: `frontend/src/App.css`
- Usar variáveis `:root` (`--bg-primary`, `--accent-primary`, etc.)
- Classes comuns: `.card`, `.btn`, `.btn-primary`, `.form-input`, `.page-header`, `.loading`, `.modal-overlay`

## Código

- Comentários mínimos; nomes em inglês no código, labels UI em português
- Backend: um router por domínio em `backend/routes/`
- Não commitar `.env`; exemplos em `.env.example`

## Payday (planejamento)

`computePlanningMonth` em `frontend/src/lib/yearMonth.ts` e `mobile/src/lib/yearMonth.ts`, aplicado ao iniciar e ao salvar settings:

- Se `diaAtual > payday` → planejar **próximo** mês civil
- Se `diaAtual <= payday` → planejar **mês civil atual**

Isso define o mês inicial de Dashboard e Months (web: `selectedYear` / `selectedMonth` no `App.tsx`; mobile: `SelectedMonthContext`). O cálculo parte do dia 1 do mês para não estourar em dias 29–31.
