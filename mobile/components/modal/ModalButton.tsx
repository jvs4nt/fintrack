import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { FontFamily } from '@/constants/Typography';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
};

export function ModalButton({ label, onPress, variant = 'primary', loading = false, disabled = false }: Props) {
  const theme = useTheme();
  const styles = useStyles();
  const color =
    variant === 'primary' ? theme.onAccent : variant === 'danger' ? theme.accentDanger : theme.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && styles.pressed,
        disabled && !loading && styles.disabled,
      ]}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.text, { color }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    base: {
      flex: 1,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacingMd,
      borderRadius: theme.radiusLg,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    primary: { backgroundColor: theme.accentPrimary },
    secondary: { backgroundColor: theme.bgTertiary, borderColor: theme.border },
    danger: { backgroundColor: theme.bgTertiary, borderColor: theme.accentDanger },
    pressed: { opacity: 0.75 },
    disabled: { opacity: 0.5 },
    text: { fontFamily: FontFamily.uiSemiBold, fontSize: 15 },
  })
);
