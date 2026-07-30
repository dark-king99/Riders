import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors, radius, spacing, typography} from '../theme';

interface PillProps {
  label: string;
  color: string;
  backgroundColor: string;
}

export function Pill({label, color, backgroundColor}: PillProps) {
  return (
    <View style={[styles.pill, {backgroundColor}]}>
      <View style={[styles.dot, {backgroundColor: color}]} />
      <Text style={[styles.label, {color}]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    gap: spacing.xs,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    ...typography.caption,
    fontWeight: '600',
  },
});

export const pillPresets = {
  online: {label: 'Online', color: colors.primaryDark, backgroundColor: colors.primarySoft},
  offline: {label: 'Offline', color: colors.textSecondary, backgroundColor: colors.navySoft},
} as const;
