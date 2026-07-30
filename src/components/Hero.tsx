import React from 'react';
import {StyleSheet, View, ViewStyle} from 'react-native';
import {colors, radius, shadow, spacing} from '../theme';

/**
 * Navy brand banner used at the top of primary screens. Layers a
 * lighter teal-tinted "glow" blob over a deep navy panel to give the
 * flat color some depth without needing a gradient library.
 */
export function Hero({style, children}: {style?: ViewStyle; children: React.ReactNode}) {
  return (
    <View style={[styles.hero, style]}>
      <View style={styles.glow} />
      <View style={styles.glowTeal} />
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.navy,
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...shadow.lg,
  },
  glow: {
    position: 'absolute',
    top: -70,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: colors.surfaceDarkAlt,
    opacity: 0.7,
  },
  glowTeal: {
    position: 'absolute',
    bottom: -60,
    left: -40,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: colors.primary,
    opacity: 0.18,
  },
  content: {
    padding: spacing.xl,
  },
});
