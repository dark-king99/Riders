import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import {colors, radius, shadow, spacing, typography} from '../theme';

interface BentoCardProps {
  /** Grid width: 'full' spans both columns, 'half' takes one. */
  span?: 'full' | 'half';
  title?: string;
  onPress?: () => void;
  style?: ViewStyle;
  children: React.ReactNode;
}

/**
 * A single tile in the Bento grid. Tiles are laid out by <BentoGrid>
 * using flex-wrap; a 'half' tile occupies one of two columns.
 */
export function BentoCard({span = 'half', title, onPress, style, children}: BentoCardProps) {
  const content = (
    <View style={[styles.card, span === 'full' ? styles.full : styles.half, style]}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children}
    </View>
  );
  if (!onPress) {
    return content;
  }
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={span === 'full' ? styles.touchFull : styles.touchHalf}>
      <View style={[styles.card, styles.stretch, style]}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {children}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    minHeight: 108,
    ...shadow.sm,
  },
  stretch: {
    flex: 1,
  },
  full: {
    width: '100%',
  },
  half: {
    flexGrow: 1,
    flexBasis: '44%',
  },
  touchFull: {
    width: '100%',
  },
  touchHalf: {
    flexGrow: 1,
    flexBasis: '44%',
  },
  title: {
    ...typography.overline,
    color: colors.primaryDark,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
});
