import React, {useEffect, useRef} from 'react';
import {Animated, Easing, Pressable, StyleSheet, ViewStyle} from 'react-native';

/**
 * Motion primitives for the whole app, built on the native-driven
 * Animated API (React Native's equivalent of CSS transitions +
 * spring physics). Every entrance, press and pulse in the app goes
 * through these so timing and feel stay consistent.
 */

export type MotionPreset = 'fade' | 'fadeUp' | 'fadeDown' | 'scaleIn' | 'slideRight';

const SPRING = {friction: 9, tension: 60, useNativeDriver: true} as const;

interface MotionViewProps {
  preset?: MotionPreset;
  /** Delay before the entrance starts (stagger lists by index). */
  delay?: number;
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
}

/** Animates its children in when mounted. */
export function MotionView({preset = 'fadeUp', delay = 0, style, children}: MotionViewProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(progress, {
        toValue: 1,
        duration: 340,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [progress, delay]);

  const transform = (() => {
    switch (preset) {
      case 'fadeUp':
        return [{translateY: progress.interpolate({inputRange: [0, 1], outputRange: [18, 0]})}];
      case 'fadeDown':
        return [{translateY: progress.interpolate({inputRange: [0, 1], outputRange: [-18, 0]})}];
      case 'slideRight':
        return [{translateX: progress.interpolate({inputRange: [0, 1], outputRange: [-24, 0]})}];
      case 'scaleIn':
        return [{scale: progress.interpolate({inputRange: [0, 1], outputRange: [0.92, 1]})}];
      default:
        return [];
    }
  })();

  return (
    <Animated.View style={[style, {opacity: progress, transform}]}>{children}</Animated.View>
  );
}

interface PressableScaleProps {
  onPress?: () => void;
  disabled?: boolean;
  /** Scale while pressed. */
  pressedScale?: number;
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
}

/** Pressable with a springy scale-down on touch. */
export function PressableScale({
  onPress,
  disabled,
  pressedScale = 0.97,
  style,
  children,
}: PressableScaleProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const to = (value: number) => Animated.spring(scale, {toValue: value, ...SPRING}).start();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      onPressIn={() => to(pressedScale)}
      onPressOut={() => to(1)}
      style={style}>
      <Animated.View style={{transform: [{scale}]}}>{children}</Animated.View>
    </Pressable>
  );
}

interface PulseProps {
  /** Ring color. */
  color: string;
  /** Diameter of the resting dot the ring expands from. */
  size?: number;
  /** Pause the animation (e.g. when stationary). */
  active?: boolean;
  style?: ViewStyle;
}

/** Expanding ring used behind live markers and "online" indicators. */
export function Pulse({color, size = 14, active = true, style}: PulseProps) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      progress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, active]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pulse,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: progress.interpolate({inputRange: [0, 0.7, 1], outputRange: [0.5, 0.15, 0]}),
          transform: [{scale: progress.interpolate({inputRange: [0, 1], outputRange: [1, 3.2]})}],
        },
        style,
      ]}
    />
  );
}

/**
 * Crossfade + slide between screens keyed by `screenKey` — the app's
 * navigation transition.
 */
export function ScreenTransition({
  screenKey,
  style,
  children,
}: {
  screenKey: string;
  style?: ViewStyle | ViewStyle[];
  children: React.ReactNode;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress, screenKey]);

  return (
    <Animated.View
      style={[
        styles.fill,
        style,
        {
          opacity: progress,
          transform: [
            {translateY: progress.interpolate({inputRange: [0, 1], outputRange: [12, 0]})},
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  pulse: {
    position: 'absolute',
  },
});
