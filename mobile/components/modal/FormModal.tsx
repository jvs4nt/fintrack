import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppModal } from '@/components/modal/AppModal';
import { ModalButton } from '@/components/modal/ModalButton';
import { ModalError } from '@/components/modal/ModalError';
import { FontFamily } from '@/constants/Typography';
import type { ModalFlowProps } from '@/src/hooks/useModalFlow';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';

type Props = ModalFlowProps & {
  title: string;
  onSubmit: () => void;
  submitLabel?: string;
  children: React.ReactNode;
};

/** Formulário em modal. Use com `useModalFlow()`: `<FormModal {...flow.props} title=… onSubmit=…>`. */
export function FormModal({
  visible,
  saving,
  error,
  success,
  onClose,
  onClosed,
  title,
  onSubmit,
  submitLabel = 'Salvar',
  children,
}: Props) {
  const theme = useTheme();
  const styles = useStyles();

  return (
    <AppModal visible={visible} success={success} size="form" onClose={onClose} onClosed={onClosed}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}>
          <Ionicons name="close" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      <View style={styles.footer}>
        <ModalError message={error} />
        <View style={styles.actions}>
          <ModalButton label="Cancelar" variant="secondary" onPress={onClose} />
          <ModalButton label={submitLabel} onPress={onSubmit} loading={saving} />
        </View>
      </View>
    </AppModal>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacingMd,
      paddingHorizontal: theme.spacingLg,
      paddingTop: theme.spacingLg,
      paddingBottom: theme.spacingMd,
    },
    title: { flex: 1, fontFamily: FontFamily.uiSemiBold, fontSize: 18, color: theme.textPrimary },
    close: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.bgTertiary,
    },
    closePressed: { opacity: 0.7 },
    scroll: { flexGrow: 0, flexShrink: 1 },
    body: { paddingHorizontal: theme.spacingLg, paddingBottom: theme.spacingSm },
    footer: { padding: theme.spacingLg, paddingTop: theme.spacingMd, gap: theme.spacingMd },
    actions: { flexDirection: 'row', gap: theme.spacingSm },
  })
);
