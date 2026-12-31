# FinTrack — guia para agentes

Organizador financeiro pessoal (pt-BR). Três projetos npm independentes, sem workspace na raiz: rode `npm` dentro de cada pasta.

| Pasta | O que é |
|-------|---------|
| `backend/` | API Express 4 + Prisma 6, Postgres no **Neon**; valida o JWT do Supabase Auth |
| `frontend/` | Web React 18 + Vite, CSS puro |
| `mobile/` | App Expo SDK 54 — ver `mobile/AGENTS.md` |
| `spec/` | Contratos e contexto. Índice em `spec/README.md`: leia só o que a tarefa pede |

O Supabase é usado **só para autenticação**; os dados ficam no Neon. O `README.md` da raiz está desatualizado (cita SQLite e arquivos `.js`): prefira `spec/`, e o código quando os dois divergirem.

## Regras

- UI e mensagens em português; identificadores no código em inglês.
- HTTP só pelos clientes: `frontend/src/hooks/useApi.ts` e `mobile/src/lib/api.ts`.
- Não há pacote compartilhado: web e mobile têm **cópias** de `types.ts`, `yearMonth.ts`, `ensureCategory.ts`, `useCountUp.ts`, `useModalFlow.ts` e `features.ts`. Mudou um, avalie o outro.
- Mudança de contrato: rota → os dois clientes → os dois `types.ts` → `spec/backend/API.md` e `frontend/src/data/apiReference.ts`, na mesma tarefa.
- O APK instalado não se atualiza sozinho: a API precisa continuar compatível com versões antigas do app.
- Toda query do backend filtra por `userId`.
- Não há testes automatizados nem CI.
