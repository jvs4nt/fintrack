# FinTrack mobile — guia para agentes

Expo **SDK 54**, Expo Router 6, React Native 0.81 (New Architecture), React 19, TypeScript strict. A API do Expo muda entre versões: consulte https://docs.expo.dev/versions/v54.0.0/ antes de usar um módulo.

Leia conforme a tarefa:

- `../spec/mobile/CONTEXT.md` — decisões de UI, tema, navegação, env e build
- `../spec/mobile/KNOWN-ISSUES.md` — bugs conhecidos; confira antes de investigar e atualize ao corrigir
- `../spec/backend/API.md` — contrato da API

## Onde fica cada coisa

| Caminho | Conteúdo |
|---------|----------|
| `app/_layout.tsx` | Providers (tema → auth → diálogos), fontes, splash, Stack raiz |
| `app/(auth)/login.tsx` | Login, cadastro e link mágico |
| `app/(app)/_layout.tsx` | Proteção de sessão, `SelectedMonthProvider` e abas |
| `app/(app)/*.tsx` | Telas: `index` (Dashboard), `months`, `fixed`, `settings`; ocultas: `cards`, `savings`, `agent` |
| `components/` | UI reutilizável |
| `constants/` | Paletas (`Colors.ts`) e fontes (`Typography.ts`) |
| `src/lib/` | `api.ts`, `localCache.ts`, sessão Supabase, helpers de valor, mês e categoria |
| `src/context/`, `src/theme/`, `src/hooks/` | Estado compartilhado, tema e hooks |

O alias `@/` aponta para `mobile/`, não para `src/`: use `@/src/lib/api` e `@/components/PageShell`.

Sobras do template Expo, sem uso no app: `EditScreenInfo`, `ExternalLink`, `StyledText`, `Themed`, `useClientOnlyValue*`, `useColorScheme*` e `components/__tests__/` (não há Jest instalado).

## Padrões a seguir

- **Estilo:** `const useStyles = createThemedStyles((theme) => StyleSheet.create({...}))` e `useTheme()` para cores inline. Nada de cor fixa nem import direto da paleta. Teste nos temas claro e escuro.
- **Texto:** sempre defina `fontFamily` com `FontFamily`; `fontWeight` não seleciona as fontes carregadas.
- **Tela nova:** use `PageShell`, que já trata safe area, altura da tab bar e transição. Telas com cabeçalho fixo usam `TabScreenTransition` direto.
- **As abas ficam montadas:** `useEffect` de montagem não roda de novo ao voltar à aba. Carregue dados com `useCachedQuery` (abaixo), que já recarrega ao focar e descarta respostas atrasadas.
- **Mês:** Dashboard e Meses compartilham `useSelectedMonth()`; espere `ready` antes de buscar dados.
- **Valor digitado:** o teclado `decimal-pad` em pt-BR produz vírgula. Leia com `parseAmountInput` e preencha a edição com `formatAmountInput` (`src/lib/amount.ts`); nunca `parseFloat` direto.
- **Datas:** `MonthEntry.date` é string `YYYY-MM-DD`. Para exibir, `formatEntryDate()`; `new Date(date)` sem hora mostra o dia anterior no fuso do Brasil.
- **Listas e valores:** `formatBrl()` de `src/lib/format.ts`, nunca um `Intl.NumberFormat` por chamada. Linha de lista numa tela com formulário: `memo` e callbacks estáveis, senão cada tecla redesenha tudo.
- **Modal:** nunca `Modal` ou `Alert` do React Native direto; tudo passa por `components/modal/AppModal`.
  - Formulário: `const flow = useModalFlow()` + `<FormModal {...flow.props} title onSubmit>`. Grave dentro de `flow.submit(async () => { …; return 'Salvo' })`: o retorno vira o check verde e o que for lançado (validação incluída) aparece no próprio modal.
  - Fora de formulário (`src/utils/alerts.ts`): `confirmDelete()`, `chooseAction()`, `showSuccess()` e `showError()`. Não os chame com um `FormModal` aberto: o iOS não apresenta dois modais ao mesmo tempo. `await flow.submit()` só resolve depois que o modal saiu da tela.
- **Categoria:** `CategoryPicker` no formulário e `ensureCategoryExists()` ao salvar.
- **Módulo oculto:** `src/config/features.ts` (`FEATURE_PAYMENTS`, `FEATURE_SAVINGS`, ambos `false`). Não remova o código das telas ocultas.

## Abertura instantânea (cache local)

Requisito do usuário: abrir o app mostrando dados na hora. Não reintroduza espera de rede antes da primeira tela.

- `AuthProvider` abre pela sessão em disco, mesmo com token vencido, e carrega o cache antes de liberar as telas. A renovação ocorre em `fetchApi`; só o evento `SIGNED_OUT` leva ao login.
- `useCachedQuery(key, fetcher)` devolve a última resposta salva e atualiza em segundo plano. Use `isPrevious` para não mostrar dados de um mês sob o nome de outro, e `LoadError` para falhas.
- Dado que muda pouco (categorias): passe `{ staleMs }` para não buscar a cada foco. Depois de criar um, chame `reload()`.
- Chaves em `cacheKeys` (`src/lib/localCache.ts`). Mudou o formato de um valor salvo: suba a versão em `PREFIX`.
- O cache é separado por usuário e apagado no logout. Depois de gravar, chame `reload()`.

## Regras de negócio que surpreendem

- `GET /months/:y/:m` e `GET /dashboard/summary` **gravam no banco**: criam os lançamentos dos fixos ativos. `?sync=0` evita.
- Excluir um lançamento fixo grava um `FixedMonthSkip`, e ele não volta naquele mês.
- Editar um fixo não altera meses já gerados; o usuário escolhe propagar.
- "Sincronizar fixos" (modo `upsert`) sobrescreve edições manuais feitas nos lançamentos fixos do mês.
- `year`/`month` do lançamento são independentes de `date`: mudar a data não move o lançamento de mês.
- Payday: se o dia de hoje é maior que o payday, o app abre no mês seguinte.
- Qualquer 401 da API limpa a sessão local e leva ao login.

## Não altere sem motivo

- `@supabase/supabase-js` fixo em **2.74.0**: a spec registra que versões ≥ 2.95 quebram o build Hermes.
- Não use `animation` em `Tabs`, nem `position: 'absolute'` ou `elevation` na tab bar. Motivos em `spec/mobile/CONTEXT.md`.
- A sessão fica no AsyncStorage porque passa do limite de 2 KB do SecureStore.
- Instale pacotes com `npx expo install <pacote>`, que escolhe a versão compatível com o SDK.

## Rodar e verificar

```bash
npm ci
npx tsc --noEmit                                               # deve terminar sem erros
npx expo export --platform android --output-dir /tmp/ft-export # compila o bundle Hermes sem emulador
npx expo-doctor                                                # pendências já conhecidas em KNOWN-ISSUES.md
npm run start                                                  # Expo Go; exige mobile/.env
```

Typecheck e export não validam aparência nem comportamento em aparelho: diga ao usuário o que falta testar no celular.

Resolução da URL da API (`src/lib/api.ts`), na ordem:

1. `EXPO_PUBLIC_DEV_API_BASE_URL`, só em dev
2. `http://10.0.2.2:3333/api` em emulador Android, inclusive em release
3. `http://<host do Metro>:3333/api`, em dev
4. `EXPO_PUBLIC_API_BASE_URL`

**WSL2 em modo NAT:** o celular não alcança o IP interno do WSL. Use rede espelhada (`networkingMode=mirrored`) ou encaminhe as portas 8081 e 3333 no Windows. `expo start --tunnel` resolve só o Metro; a API ainda precisa de `EXPO_PUBLIC_DEV_API_BASE_URL`. Apontar essa variável para o Railway usa **dados de produção**.

Alterar `app.json`, plugins ou dependência nativa exige novo APK (`npm run build:apk`). O build no EAS só deve ser disparado a pedido do usuário.
