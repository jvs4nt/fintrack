# Mobile — problemas conhecidos

Levantamento de 2026-12-29 por leitura de código, sem teste em aparelho. Ao corrigir um item, remova-o daqui.

Baseline na mesma data: `tsc --noEmit` sem erros e `expo export --platform android` concluído.

## Alta

1. **Link mágico não conclui o login no app.** `signInWithMagicLink` envia o deep link, mas nada lê os tokens da URL de retorno: `detectSessionInUrl` é `false` e não há listener de `Linking` nem `setSession` do Supabase. Entrar com senha funciona.

## Média

2. **APK em emulador Android não acessa a produção.** `resolveApiBaseUrl` troca o host por `10.0.2.2` também em release.
3. **Cadastro sem `emailRedirectTo`.** `signUp` não envia o redirect; o link de confirmação usa a Site URL do Supabase.

## Baixa

4. `PILL_BG` em `components/FinTrackTabBar.tsx` é o verde do tema escuro fixo; no claro deveria seguir `theme.accentSoft`.
5. Totais de Fixos somam também os itens inativos.
6. Data do lançamento é texto livre `YYYY-MM-DD`, sem validação nem seletor.
7. `expo-doctor`: `android.usesCleartextTraffic` não é aceito no schema do `app.json` (o caminho documentado é o plugin `expo-build-properties`), e quatro pacotes Expo têm patch pendente.
8. `app.json` não define `android.versionCode`, e `eas.json` usa `appVersionSource: local`: incrementar manualmente antes de publicar na Play Store.
9. `expo export --platform web` falha na renderização estática (`web.output: "static"`); já falhava antes do cache local. Para testar no navegador, use `"single"` numa cópia.

## A conferir em aparelho

- Teclado nos formulários: `AppModal` usa `KeyboardAvoidingView`; conferir no Android se o último campo e os botões ficam visíveis.
- HTTP em claro no APK, dado o item 7.
- Tempo de abertura com o cache local: medido só no navegador, com latência simulada.
