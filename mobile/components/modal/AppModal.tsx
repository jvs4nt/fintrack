import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { SuccessPanel } from '@/components/modal/SuccessPanel';
import type { ModalSuccess } from '@/src/hooks/useModalFlow';
import { createThemedStyles } from '@/src/theme/ThemeContext';

const ENTER = { duration: 260, easing: Easing.out(Easing.cubic) };
const EXIT = { duration: 160, easing: Easing.in(Easing.quad) };
const OFFSET_Y = 20;
const SCALE_FROM = 0.94;

export type AppModalProps = {
  visible: boolean;
  /** Preenchido, troca o conteúdo pelo check verde e fecha sozinho. */
  success?: ModalSuccess | null;
  /** `dialog` para mensagens curtas; `form` para formulários. */
  size?: 'dialog' | 'form';
  onClose: () => void;
  /** Depois da animação de saída, com o modal já fora da tela. */
  onClosed?: () => void;
  children?: React.ReactNode;
};

/**
 * Base de todos os modais do app: cartão central arredondado, fundo escurecido, entrada e saída animadas.
 * Não use `Modal` do React Native direto nas telas: prefira `FormModal` ou `src/utils/alerts.ts`.
 */
export function AppModal({ visible, success = null, size = 'dialog', onClose, onClosed, children }: AppModalProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [shownSuccess, setShownSuccess] = useState<ModalSuccess | null>(success);
  /* O Modal nativo leva alguns quadros para aparecer: animar antes do onShow perderia o começo. */
  const presented = useRef(false);
  const latest = useRef({ visible, success, onClosed });
  const backdrop = useSharedValue(0);
  const card = useSharedValue(0);

  if (visible && !mounted) {
    setMounted(true);
    setShownSuccess(success);
  }

  useEffect(() => {
    latest.current = { visible, success, onClosed };
  });

  const animateIn = useCallback(() => {
    backdrop.value = withTiming(1, ENTER);
    card.value = withTiming(1, ENTER);
  }, [backdrop, card]);

  const handleShow = useCallback(() => {
    presented.current = true;
    if (latest.current.visible) animateIn();
  }, [animateIn]);

  const finishExit = useCallback(() => {
    if (latest.current.visible) return;
    presented.current = false;
    setMounted(false);
  }, []);

  const swapToSuccess = useCallback(() => {
    setShownSuccess(latest.current.success);
    card.value = withTiming(1, ENTER);
  }, [card]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      if (presented.current) {
        setShownSuccess((current) => (latest.current.success ? current : null));
        animateIn();
      }
      return;
    }
    Keyboard.dismiss();
    backdrop.value = withTiming(0, EXIT);
    card.value = withTiming(0, EXIT, (finished) => {
      if (finished) scheduleOnRN(finishExit);
    });
  }, [visible, mounted, animateIn, finishExit, backdrop, card]);

  useEffect(() => {
    if (!visible || !success || shownSuccess === success) return;
    Keyboard.dismiss();
    card.value = withTiming(0, EXIT, (finished) => {
      if (finished) scheduleOnRN(swapToSuccess);
    });
  }, [visible, success, shownSuccess, swapToSuccess, card]);

  const wasMounted = useRef(mounted);
  useEffect(() => {
    if (wasMounted.current && !mounted) latest.current.onClosed?.();
    wasMounted.current = mounted;
  }, [mounted]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: card.value,
    transform: [
      { translateY: (1 - card.value) * OFFSET_Y },
      { scale: SCALE_FROM + card.value * (1 - SCALE_FROM) },
    ],
  }));

  if (!mounted) return null;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onShow={handleShow}
      onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
        />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.fill} pointerEvents="box-none">
        <View
          pointerEvents="box-none"
          style={[styles.center, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
          <Animated.View
            accessibilityViewIsModal
            style={[styles.card, size === 'form' && !shownSuccess ? styles.cardForm : styles.cardDialog, cardStyle]}>
            {shownSuccess ? <SuccessPanel {...shownSuccess} onDone={onClose} /> : children}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    fill: { flex: 1 },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: theme.overlay },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacingMd },
    card: {
      width: '100%',
      flexShrink: 1,
      backgroundColor: theme.bgSecondary,
      borderRadius: theme.radiusModal,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
    },
    cardForm: { maxWidth: 460 },
    cardDialog: { maxWidth: 340 },
  })
);
