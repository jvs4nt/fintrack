import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createThemedStyles } from '@/src/theme/ThemeContext';
import { FontFamily } from '@/constants/Typography';

type LoadErrorProps = {
  message: string;
  /** Há dados salvos na tela: o aviso diz que podem estar desatualizados. */
  showingSaved?: boolean;
  onRetry: () => void;
};

export function LoadError({ message, showingSaved = false, onRetry }: LoadErrorProps) {
  const styles = useStyles();
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Text style={styles.title}>
        {showingSaved ? 'Não foi possível atualizar. Mostrando os últimos dados salvos.' : 'Não foi possível carregar.'}
      </Text>
      <Text style={styles.message}>{message}</Text>
      <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
        <Text style={styles.retry}>Tentar novamente</Text>
      </Pressable>
    </View>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    box: {
      backgroundColor: theme.bgSecondary,
      borderRadius: theme.radiusMd,
      borderWidth: 1,
      borderColor: theme.accentWarning,
      padding: theme.spacingMd,
      marginBottom: theme.spacingMd,
      gap: theme.spacingXs,
    },
    title: { fontFamily: FontFamily.uiSemiBold, fontSize: 13, color: theme.textPrimary },
    message: { fontFamily: FontFamily.ui, fontSize: 12, color: theme.textSecondary },
    retry: { fontFamily: FontFamily.uiSemiBold, fontSize: 13, color: theme.accentPrimary, marginTop: 4 },
  })
);
