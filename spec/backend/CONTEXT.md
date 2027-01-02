# Backend — Contexto

## Entry point

`backend/server.ts` — Express, CORS, `express.json()`, logging, **`GET /api/health` público**, middleware `requireAuth` em `/api/*`, rotas, 404, error handler.

## Estrutura

```
backend/
├── server.ts
├── middleware/auth.ts     # JWT Supabase → req.userId
├── lib/supabase.ts
├── types/auth.ts
├── prisma/
│   ├── schema.prisma      # PostgreSQL (Neon)
│   ├── client.ts
│   ├── seed.js            # requer SEED_USER_ID
│   └── migrations/
├── services/
│   ├── syncFixed.ts       # sync, propagate, FixedMonthSkip
│   ├── entries.ts         # excluir lançamento, categoria, resumo do mês
│   └── telegram/          # bot, interpretação e conexão
└── routes/
    └── … (todas filtram por userId)
```

## Prisma

- Import: `import prisma from '../prisma/client'`
- Provider: **postgresql** (`DATABASE_URL` + `DIRECT_URL`)
- Multi-tenant por `userId` em todas as queries de negócio

### Conexão Neon

O banco é Postgres no **Neon**. O cliente Prisma usa **somente** `DATABASE_URL` em runtime.

- **`DATABASE_URL`**: connection string **com pooling** do Dashboard Neon (host `ep-<id>-pooler.<region>.aws.neon.tech`).
- **`DIRECT_URL`**: mesma string **sem** o `-pooler` no host — use só para `prisma migrate` / `db push`.

Ver também `backend/.env.example`.

## Auth

- `middleware/auth.ts` — `Authorization: Bearer <token>`
- Tokens ES256/RS256 (caso deste projeto) são validados **localmente** com as chaves públicas do JWKS, carregadas ao subir e guardadas por 24 h; não há chamada ao Supabase por request
- `SUPABASE_JWT_SECRET` só vale para tokens HS256 (legado) e não é necessário
- Se a validação local não puder decidir (JWKS fora do ar, algoritmo sem chave), o fallback é `supabase.auth.getUser(token)`
- Consequência: um logout remoto só passa a valer na API quando o token expira (até 1 h)
- Rotas usam `getUserId(req)` de `types/auth.ts`

## Padrão de rota

```typescript
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    /* prisma where: { userId } */
    res.json(data);
  } catch { res.status(500).json({ error: '...' }); }
});
```

## Regras de domínio importantes

### Sync de fixos → MonthEntry

Centralizado em `services/syncFixed.ts`:

- `syncFixedForMonth(userId, year, month, { mode })` — `create-only` ou `upsert`; remove `MonthEntry` duplicados (mesmo `type` + `fixedRefId` no mês) antes de criar/atualizar
- **Não cria** entry se existir `FixedMonthSkip` para aquele fixo/mês
- `recordFixedMonthSkip` — chamado ao excluir lançamento fixo em Meses/agente
- `clearFixedMonthSkips` — ao excluir fixo pai
- `propagateFixedToEntries({ userId, fixedType, fixedId, ... })`

Usado por `GET /months/:y/:m` (sync embutido, `?sync=0` para pular), `POST .../sync-fixed`, dashboard summary e propagate.

### Settings

- PK = `userId` (um registro por usuário)
- `GET` cria `{ payday: 1 }` se ausente

### Agente (`/api/agent/chat`)

- Rule-based, escopo `userId`
- Delete com confirmação + `FixedMonthSkip` para fixos

### Bot do Telegram (`services/telegram/`)

- `bot.ts`: long polling (`getUpdates`), comandos, botões e edição. Sobe com o servidor se houver `TELEGRAM_BOT_TOKEN`. Um processo por token: **dev e produção usam bots diferentes**, e a API não pode ter mais de uma réplica
- `interpreter.ts`: Claude Code (`claude -p`, sem ferramentas) com a **assinatura pessoal** do dono, não a API paga. O Haiku lê toda mensagem e decide a ação (criar, editar, apagar, resumo ou conversa); o Sonnet só responde perguntas. O modelo nunca grava: `bot.ts` valida tudo, confere se os ids são da conta e pede confirmação para apagar
- `snapshot.ts`: retrato da conta enviado ao Claude em cada mensagem (12 meses, fixos, metas, totais já somados). Cartões e reservas ficam de fora enquanto as flags estiverem desligadas
- `conversation.ts`: últimas trocas em memória (2 h); um reinício apaga
- `links.ts`: só `TELEGRAM_OWNER_USER_ID` conecta. Não remova essa trava: a assinatura não pode atender outras pessoas
- Mês do lançamento = regra do payday aplicada à data dele (`lib/planningMonth.ts`, fuso de São Paulo)
- Sem o Claude (limite, token vencido), aceita só `descrição valor`; botões e `/resumo` não dependem dele

## Scripts

| Script | Comando |
|--------|---------|
| start | `tsx server.ts` |
| dev | `tsx watch server.ts` |
| seed | `SEED_USER_ID=... node prisma/seed.js` |

## Env

Ver `backend/.env.example`.

## Extensão

Nova entidade: model com `userId` → migrate → rota com `getUserId` → `useApi` + `types.ts` → specs.
