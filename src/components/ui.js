// src/components/ui.js
// Componentes visuales reutilizables (degradados, botones, tarjetas)
import React, { useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  StyleSheet,
} from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { COLORS, GRADIENTS, RADIUS, SHADOWS } from '../utils/theme';
import { MassIcon } from './MassIcon';

let gradientCounter = 0;

/**
 * Fondo degradado basado en react-native-svg compatible con Android Fabric (RN 0.88).
 * Mide el border-box real mediante onLayout (incluyendo padding y crecimiento dinámico
 * de hijos/ScrollViews) y aplica color sólido de respaldo para evitar recortes visuales.
 */
export const GradientView = ({
  colors = GRADIENTS.hero,
  start = { x: 0, y: 0 },
  end = { x: 1, y: 1 },
  style,
  children,
  pointerEvents,
}) => {
  const id = useMemo(() => `grad${++gradientCounter}`, []);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const handleLayout = useCallback(e => {
    const { width, height } = e.nativeEvent.layout;
    const w = Math.ceil(width);
    const h = Math.ceil(height);
    setSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
  }, []);

  const fallbackBg = colors?.[colors.length - 1] || COLORS.massBlue;

  return (
    <View
      onLayout={handleLayout}
      pointerEvents={pointerEvents}
      style={[{ backgroundColor: fallbackBg }, styles.gradientBase, style]}>
      {size.width > 0 && size.height > 0 && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={id} x1={start.x} y1={start.y} x2={end.x} y2={end.y}>
                {colors.map((c, i) => (
                  <Stop
                    key={`${c}-${i}`}
                    offset={colors.length === 1 ? 0 : i / (colors.length - 1)}
                    stopColor={c}
                  />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={size.width} height={size.height} fill={`url(#${id})`} />
          </Svg>
        </View>
      )}
      {children}
    </View>
  );
};

/**
 * Botón principal con micro-animación de escala al presionar.
 */
export const PrimaryButton = ({
  label,
  onPress,
  icon,
  variant = 'yellow', // 'yellow' | 'blue' | 'outline' | 'danger'
  loading = false,
  disabled = false,
  style,
  rightText,
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn = () =>
    Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 40 }).start();
  const pressOut = () =>
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 8 }).start();

  const palettes = {
    yellow: { bg: COLORS.massYellow, fg: COLORS.massBlueDark, shadow: SHADOWS.card },
    blue: { bg: COLORS.massBlue, fg: '#FFFFFF', shadow: SHADOWS.floating },
    primary: { bg: COLORS.massBlue, fg: '#FFFFFF', shadow: SHADOWS.floating },
    outline: { bg: COLORS.surface, fg: COLORS.massBlue, shadow: null, border: COLORS.massBlue },
    danger: { bg: COLORS.massRedLight, fg: COLORS.massRed, shadow: null },
  };
  const palette = palettes[variant] || palettes.blue;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        disabled={disabled || loading}
        style={[
          styles.primaryBtn,
          { backgroundColor: palette.bg, opacity: disabled ? 0.5 : 1 },
          palette.border && { borderWidth: 1.5, borderColor: palette.border },
          palette.shadow,
        ]}>
        {loading ? (
          <ActivityIndicator color={palette.fg} />
        ) : (
          <>
            {icon && <MassIcon name={icon} size={18} color={palette.fg} strokeWidth={2.2} />}
            <Text style={[styles.primaryBtnText, { color: palette.fg }]}>{label}</Text>
            {rightText ? (
              <View style={[styles.rightPill, { backgroundColor: variant === 'yellow' ? 'rgba(0,31,102,0.1)' : 'rgba(255,255,255,0.18)' }]}>
                <Text style={[styles.rightPillText, { color: palette.fg }]}>{rightText}</Text>
              </View>
            ) : null}
          </>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
};

/**
 * Tarjeta de sección con título opcional.
 */
export const SectionCard = ({ title, step, right, children, style }) => (
  <View style={[styles.sectionCard, SHADOWS.card, style]}>
    {(title || right) && (
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          {step ? (
            <View style={styles.stepBubble}>
              <Text style={styles.stepBubbleText}>{step}</Text>
            </View>
          ) : null}
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
        {right}
      </View>
    )}
    {children}
  </View>
);

/**
 * Cabeceras limpias sin decoración geométrica superpuesta.
 */
export const HeroDecor = () => null;

const styles = StyleSheet.create({
  gradientBase: {
    overflow: 'hidden',
  },
  primaryBtn: {
    height: 52,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  rightPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginLeft: 4,
  },
  rightPillText: {
    fontSize: 13,
    fontWeight: '900',
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  stepBubble: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.massBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBubbleText: {
    color: COLORS.massYellow,
    fontSize: 11,
    fontWeight: '900',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.textPrimary,
  },
  decorCircle: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    opacity: 0.08,
  },
  decorRing: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255, 209, 0, 0.35)',
  },
});
