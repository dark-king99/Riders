import React, {useEffect, useState} from 'react';
import {Modal, StyleSheet, Text, View} from 'react-native';
import {formatMoney} from '../config';
import {colors, radius, spacing, typography} from '../theme';
import type {DeliveryRequest} from '../types';
import {PrimaryButton} from './PrimaryButton';

interface DeliveryRequestModalProps {
  request: DeliveryRequest | null;
  /** Server round-trip in flight for accept/decline. */
  busy?: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Incoming delivery request. Auto-declines when the countdown reaches
 * zero, mirroring dispatcher-side expiry.
 */
export function DeliveryRequestModal({
  request,
  busy = false,
  onAccept,
  onDecline,
}: DeliveryRequestModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!request) {
      return;
    }
    setSecondsLeft(request.expiresInSeconds);
    const timer = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          onDecline();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // Re-arm only when a new request arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.id]);

  if (!request) {
    return null;
  }

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onDecline}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {request.directRequest ? 'Direct Request For You' : 'New Delivery Request'}
            </Text>
            <View style={styles.countdown}>
              <Text style={styles.countdownText}>{secondsLeft}s</Text>
            </View>
          </View>

          <View style={styles.payoutRow}>
            <Text style={styles.payout}>{formatMoney(request.riderCommission)}</Text>
            <Text style={styles.distance}>{request.distanceKm} km</Text>
          </View>

          <View style={styles.stop}>
            <View style={[styles.stopDot, {backgroundColor: colors.primary}]} />
            <View style={styles.stopText}>
              <Text style={styles.stopLabel}>Pickup</Text>
              <Text style={styles.stopAddress}>{request.pickup.address}</Text>
            </View>
          </View>
          <View style={styles.stop}>
            <View style={[styles.stopDot, {backgroundColor: colors.success}]} />
            <View style={styles.stopText}>
              <Text style={styles.stopLabel}>Drop-off</Text>
              <Text style={styles.stopAddress}>{request.dropoff.address}</Text>
            </View>
          </View>

          <Text style={styles.note}>{request.packageNote}</Text>

          <View style={styles.actions}>
            <PrimaryButton
              label="Decline"
              variant="ghost"
              disabled={busy}
              onPress={onDecline}
              style={styles.actionButton}
            />
            <PrimaryButton
              label="Accept"
              variant="success"
              loading={busy}
              onPress={onAccept}
              style={styles.actionButton}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 20, 24, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  countdown: {
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  countdownText: {
    ...typography.heading,
    color: colors.warning,
  },
  payoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  payout: {
    ...typography.stat,
    color: colors.textPrimary,
  },
  distance: {
    ...typography.body,
    color: colors.textSecondary,
  },
  stop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  stopDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
  },
  stopText: {
    flex: 1,
  },
  stopLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  stopAddress: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  note: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
});
