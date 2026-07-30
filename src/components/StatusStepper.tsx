import React, {useEffect, useRef} from 'react';
import {Animated, StyleSheet, Text, View} from 'react-native';
import {colors, spacing, typography} from '../theme';
import type {DeliveryStatus} from '../types';

const RIDER_STEPS: {status: DeliveryStatus; label: string}[] = [
  {status: 'accepted', label: 'Accepted'},
  {status: 'picked_up', label: 'Picked up'},
  {status: 'in_transit', label: 'In transit'},
  {status: 'delivered', label: 'Delivered'},
];

const CUSTOMER_STEPS: {status: DeliveryStatus; label: string}[] = [
  {status: 'searching', label: 'Finding rider'},
  {status: 'accepted', label: 'Rider on way'},
  {status: 'picked_up', label: 'Picked up'},
  {status: 'in_transit', label: 'In transit'},
  {status: 'delivered', label: 'Delivered'},
];

export function stepIndex(
  status: DeliveryStatus,
  steps: {status: DeliveryStatus}[] = RIDER_STEPS,
): number {
  const i = steps.findIndex(s => s.status === status);
  // 'completed' sits past the last visible step; 'pending' maps onto the first.
  if (i !== -1) {
    return i;
  }
  return status === 'pending' ? 0 : steps.length;
}

function Dot({done, active}: {done: boolean; active: boolean}) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {toValue: 1.35, duration: 620, useNativeDriver: true}),
        Animated.timing(scale, {toValue: 1, duration: 620, useNativeDriver: true}),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scale, active]);

  return (
    <Animated.View
      style={[
        styles.dot,
        done && styles.dotDone,
        active && styles.dotActive,
        {transform: [{scale}]},
      ]}
    />
  );
}

/** Horizontal progress indicator for the delivery lifecycle. */
export function StatusStepper({
  status,
  perspective = 'rider',
}: {
  status: DeliveryStatus;
  perspective?: 'rider' | 'customer';
}) {
  const steps = perspective === 'customer' ? CUSTOMER_STEPS : RIDER_STEPS;
  const current = stepIndex(status, steps);
  const terminal = status === 'cancelled' || status === 'declined';

  return (
    <View style={styles.row}>
      {steps.map((step, i) => {
        const done = !terminal && (i < current || status === 'completed');
        const active = !terminal && i === current && status !== 'completed';
        return (
          <View key={step.status} style={styles.step}>
            <Dot done={done} active={active} />
            <Text style={[styles.label, (done || active) && styles.labelActive]}>
              {step.label}
            </Text>
            {i < steps.length - 1 && (
              <View style={[styles.connector, done && styles.connectorDone]} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.border,
    zIndex: 1,
  },
  dotDone: {
    backgroundColor: colors.success,
  },
  dotActive: {
    backgroundColor: colors.primary,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  labelActive: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  connector: {
    position: 'absolute',
    top: 6,
    left: '50%',
    width: '100%',
    height: 2,
    backgroundColor: colors.border,
  },
  connectorDone: {
    backgroundColor: colors.success,
  },
});
