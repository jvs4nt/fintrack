import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/Typography';
import { api } from '@/src/lib/api';
import { createThemedStyles, useAppTheme } from '@/src/theme/ThemeContext';
import type { TelegramStatus } from '@/src/types';
import { showError, showSuccess } from '@/src/utils/alerts';

/** Conexão com o bot do Telegram. Não aparece se o bot estiver desligado ou não for para esta conta. */
export function TelegramSection() {
  const { theme } = useAppTheme();
  const styles = useStyles();
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setStatus(await api.telegram.getStatus());
    } catch {
      /* Sem resposta, mantém o que já estava na tela. */
    }
  }, []);

  useEffect(() => {
    void refresh();
    /* A conexão termina no Telegram: ao voltar para o app, confere de novo. */
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  if (!status?.available) return null;

  async function toggle() {
    setBusy(true);
    try {
      if (status?.connected) {
        await api.telegram.disconnect();
        setStatus({ available: true, connected: false });
        showSuccess('Desconectado');
      } else {
        const { url } = await api.telegram.createLink();
        await Linking.openURL(url);
      }
    } catch (e) {
      showError('Não foi possível concluir', e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <View style={styles.divider} />
      <Text style={styles.section}>Telegram</Text>
      <Text style={styles.hint}>
        {status.connected
          ? 'Conectado. Mande “mercado 87,50” para o bot e o gasto aparece aqui.'
          : 'Registre gastos e converse sobre as suas contas por mensagem. No Telegram, toque em Iniciar.'}
      </Text>
      <Pressable style={styles.button} onPress={toggle} disabled={busy} accessibilityRole="button">
        {busy ? (
          <ActivityIndicator color={theme.accentPrimary} />
        ) : (
          <Text style={styles.buttonText}>{status.connected ? 'Desconectar' : 'Conectar'}</Text>
        )}
      </Pressable>
    </View>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    divider: {
      height: 1,
      backgroundColor: theme.border,
      marginVertical: theme.spacingLg,
    },
    section: {
      fontFamily: FontFamily.uiSemiBold,
      fontSize: 16,
      color: theme.textPrimary,
      marginBottom: theme.spacingSm,
    },
    hint: {
      fontFamily: FontFamily.ui,
      fontSize: 14,
      color: theme.textSecondary,
      marginBottom: theme.spacingMd,
    },
    button: {
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: theme.radiusMd,
      paddingVertical: theme.spacingMd,
      alignItems: 'center',
    },
    buttonText: {
      fontFamily: FontFamily.uiSemiBold,
      color: theme.accentPrimary,
    },
  })
);
