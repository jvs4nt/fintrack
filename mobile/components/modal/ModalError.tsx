import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/Typography';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';

/** Erro dentro do modal: o que foi digitado continua na tela. */
export function ModalError({ message }: { message: string | null }) {
  const theme = useTheme();
  const styles = useStyles();

  useEffect(() => {
    if (message) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }, [message]);

  if (!message) return null;
  return (
    <View style={styles.box} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Ionicons name="alert-circle" size={18} color={theme.accentDanger} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      gap: theme.spacingSm,
      padding: theme.spacingMd,
      borderRadius: theme.radiusLg,
      borderWidth: 1,
      borderColor: theme.accentDanger,
      backgroundColor: theme.bgTertiary,
    },
    text: { flex: 1, fontFamily: FontFamily.ui, fontSize: 13, lineHeight: 18, color: theme.textPrimary },
  })
);
