import React, {useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import {colors, radius, shadow, spacing, typography} from '../theme';

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}

const VARIANT_BG: Record<NonNullable<PrimaryButtonProps['variant']>, string> = {
  primary: colors.primary,
  success: colors.success,
  danger: colors.danger,
  ghost: 'transparent',
};

/** App-standard button with a springy press-down animation. */
export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: PrimaryButtonProps) {
  const isGhost = variant === 'ghost';
  const scale = useRef(new Animated.Value(1)).current;

  const springTo = (value: number) =>
    Animated.spring(scale, {toValue: value, friction: 8, tension: 120, useNativeDriver: true}).start();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      onPressIn={() => springTo(0.96)}
      onPressOut={() => springTo(1)}
      style={style}>
      <Animated.View
        style={[
          styles.button,
          {backgroundColor: VARIANT_BG[variant], transform: [{scale}]},
          !isGhost && !disabled && !loading && (variant === 'primary' ? shadow.primary : shadow.md),
          isGhost && styles.ghost,
          (disabled || loading) && styles.disabled,
        ]}>
        {loading ? (
          <ActivityIndicator color={isGhost ? colors.textPrimary : colors.textInverse} />
        ) : (
          <Text style={[styles.label, isGhost && styles.ghostLabel]}>{label}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.md,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: {
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  disabled: {
    opacity: 0.55,
  },
  label: {
    ...typography.heading,
    color: colors.textInverse,
  },
  ghostLabel: {
    color: colors.textPrimary,
  },
});
