import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppModal } from '@/components/modal/AppModal';
import { ModalButton } from '@/components/modal/ModalButton';
import { ModalError } from '@/components/modal/ModalError';
import { FontFamily } from '@/constants/Typography';
import { useModalFlow } from '@/src/hooks/useModalFlow';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';
import { registerDialogPresenter, type DialogRequest } from '@/src/utils/alerts';

/** Um único modal para confirmar, escolher e avisar. As telas o acionam por `src/utils/alerts.ts`. */
export function DialogProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const styles = useStyles();
  const { props, open, openSuccess, close, submit } = useModalFlow();
  const [request, setRequest] = useState<DialogRequest | null>(null);

  const present = useCallback(
    (next: DialogRequest) => {
      setRequest(next);
      if (next.kind === 'success') {
        openSuccess({ label: next.label, detail: next.detail });
        return;
      }
      if (next.kind === 'error') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      }
      open();
    },
    [open, openSuccess]
  );

  useEffect(() => {
    registerDialogPresenter(present);
    return () => registerDialogPresenter(null);
  }, [present]);

  return (
    <>
      {children}
      <AppModal visible={props.visible} success={props.success} onClose={props.onClose} onClosed={props.onClosed}>
        {request && request.kind !== 'success' ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {request.kind === 'error' ? (
              <View style={styles.errorBadge}>
                <Ionicons name="alert" size={30} color={theme.accentDanger} />
              </View>
            ) : null}
            <Text style={[styles.title, request.kind === 'error' && styles.centered]} accessibilityRole="header">
              {request.title}
            </Text>
            {request.message ? (
              <Text style={[styles.message, request.kind === 'error' && styles.centered]}>{request.message}</Text>
            ) : null}

            {request.kind === 'choice' ? (
              <View style={styles.options}>
                {request.options.map(({ label, action }) => (
                  <Pressable
                    key={label}
                    disabled={props.saving}
                    onPress={() => (action ? void submit(action) : close())}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.option, (pressed || props.saving) && styles.optionDimmed]}>
                    <Text style={styles.optionText}>{label}</Text>
                    <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <ModalError message={props.error} />

            <View style={styles.actions}>
              {request.kind === 'error' ? <ModalButton label="Entendi" variant="secondary" onPress={close} /> : null}
              {request.kind === 'choice' ? (
                <ModalButton label="Cancelar" variant="secondary" onPress={close} loading={props.saving} />
              ) : null}
              {request.kind === 'confirm' ? (
                <>
                  <ModalButton label="Cancelar" variant="secondary" onPress={close} />
                  <ModalButton
                    label={request.confirmLabel}
                    variant="danger"
                    onPress={() => void submit(request.action)}
                    loading={props.saving}
                  />
                </>
              ) : null}
            </View>
          </ScrollView>
        ) : null}
      </AppModal>
    </>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0, flexShrink: 1 },
    content: { padding: theme.spacingLg, gap: theme.spacingMd },
    centered: { textAlign: 'center' },
    errorBadge: {
      alignSelf: 'center',
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 2,
      borderColor: theme.accentDanger,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: { fontFamily: FontFamily.uiSemiBold, fontSize: 18, color: theme.textPrimary },
    message: { fontFamily: FontFamily.ui, fontSize: 14, lineHeight: 21, color: theme.textSecondary },
    options: { gap: theme.spacingSm },
    option: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacingSm,
      paddingHorizontal: theme.spacingMd,
      paddingVertical: theme.spacingSm,
      borderRadius: theme.radiusLg,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.bgTertiary,
    },
    optionDimmed: { opacity: 0.6 },
    optionText: { flex: 1, fontFamily: FontFamily.uiMedium, fontSize: 15, color: theme.textPrimary },
    actions: { flexDirection: 'row', gap: theme.spacingSm },
  })
);
