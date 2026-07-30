import React from 'react';
import {StyleSheet, View} from 'react-native';
import {spacing} from '../theme';

/** Wrapping two-column container for BentoCard tiles. */
export function BentoGrid({children}: {children: React.ReactNode}) {
  return <View style={styles.grid}>{children}</View>;
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
});
