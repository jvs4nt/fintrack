import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { FontFamily } from '@/constants/Typography';
import type { ModalSuccess } from '@/src/hooks/useModalFlow';
import { createThemedStyles, useTheme } from '@/src/theme/ThemeContext';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const BADGE = 84;
const CHECK_PATH = 'M26 43 L38 55 L59 32';
/** Comprimento de CHECK_PATH, para desenhar o traço com strokeDashoffset. */
const CHECK_LENGTH = 49;
const VISIBLE_MS = 1500;
/** Com detalhe há mais texto para ler. */
const VISIBLE_WITH_DETAIL_MS = 2600;

const EASE_OUT = Easing.out(Easing.cubic);

export function SuccessPanel({ label, detail, onDone }: ModalSuccess & { onDone: () => void }) {
  const theme = useTheme();
  const styles = useStyles();
  const badge = useSharedValue(0);
  const halo = useSharedValue(0);
  const check = useSharedValue(0);
  const text = useSharedValue(0);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  /* O Reanimated já pula para o valor final com "Reduzir movimento" ligado. */
  useEffect(() => {
    badge.value = withSpring(1, { mass: 1, damping: 13, stiffness: 190 });
    halo.value = withDelay(140, withTiming(1, { duration: 720, easing: EASE_OUT }));
    check.value = withDelay(200, withTiming(1, { duration: 320, easing: EASE_OUT }));
    text.value = withDelay(280, withTiming(1, { duration: 240, easing: EASE_OUT }));
  }, [badge, halo, check, text]);

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    AccessibilityInfo.announceForAccessibility(detail ? `${label}. ${detail}` : label);
    const timer = setTimeout(() => onDoneRef.current(), detail ? VISIBLE_WITH_DETAIL_MS : VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [label, detail]);

  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.4 + badge.value * 0.6 }] }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: (1 - halo.value) * 0.45,
    transform: [{ scale: 0.8 + halo.value * 0.8 }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: [{ translateY: (1 - text.value) * 8 }],
  }));
  const checkProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - check.value),
    strokeOpacity: check.value > 0 ? 1 : 0,
  }));

  return (
    <Pressable style={styles.panel} onPress={onDone} accessibilityHint="Toque para fechar">
      <View style={styles.badgeArea}>
        <Animated.View style={[styles.circle, haloStyle]} />
        <Animated.View style={[styles.circle, badgeStyle]}>
          <Svg width={BADGE} height={BADGE} viewBox="0 0 84 84">
            <AnimatedPath
              d={CHECK_PATH}
              fill="none"
              stroke={theme.onAccent}
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[CHECK_LENGTH, CHECK_LENGTH]}
              animatedProps={checkProps}
            />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={textStyle}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = createThemedStyles((theme) =>
  StyleSheet.create({
    panel: {
      alignItems: 'center',
      paddingHorizontal: theme.spacingLg,
      paddingTop: theme.spacingXl + theme.spacingSm,
      paddingBottom: theme.spacingXl,
      gap: theme.spacingLg,
    },
    badgeArea: { width: BADGE, height: BADGE },
    circle: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: BADGE / 2,
      backgroundColor: theme.accentPrimary,
    },
    label: {
      fontFamily: FontFamily.uiSemiBold,
      fontSize: 20,
      color: theme.accentPrimary,
      textAlign: 'center',
    },
    detail: {
      fontFamily: FontFamily.ui,
      fontSize: 14,
      lineHeight: 20,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: theme.spacingXs,
    },
  })
);
