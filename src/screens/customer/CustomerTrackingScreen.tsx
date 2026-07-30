import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {BentoCard} from '../../components/BentoCard';
import {LiveMap, MapPin} from '../../components/LiveMap';
import {MotionView, Pulse} from '../../components/motion';
import {PrimaryButton} from '../../components/PrimaryButton';
import {StatusStepper} from '../../components/StatusStepper';
import {formatMoney} from '../../config';
import {callPhone} from '../../services/contact';
import {useCustomer} from '../../store/CustomerContext';
import {colors, radius, spacing, typography} from '../../theme';

interface CustomerTrackingScreenProps {
  onBack: () => void;
}

const STATUS_HEADLINE: Record<string, string> = {
  searching: 'Finding you a motorcyclist…',
  pending: 'Waiting for a rider to accept…',
  accepted: 'Rider is heading to pickup',
  picked_up: 'Package picked up',
  in_transit: 'On the way to drop-off',
  delivered: 'Delivered — settling payment',
  completed: 'Delivered',
  cancelled: 'Delivery cancelled',
  declined: 'Rider declined — finding another',
};

/**
 * Live delivery status for the customer: the rider's realtime position
 * on the map, lifecycle progress, payment and cancellation.
 */
export function CustomerTrackingScreen({onBack}: CustomerTrackingScreenProps) {
  const {tracked, riderFix, paying, cancelling, lastError, clearError, pay, cancelTracked} =
    useCustomer();

  if (!tracked) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>No delivery selected</Text>
        <PrimaryButton label="Back" onPress={onBack} style={styles.emptyButton} />
      </View>
    );
  }

  const pins: MapPin[] = [
    {id: 'pickup', point: tracked.pickup.point, color: colors.primary, label: 'Pickup'},
    {id: 'dropoff', point: tracked.dropoff.point, color: colors.success, label: 'Drop-off'},
  ];

  const searching = tracked.status === 'searching' || tracked.status === 'pending';
  const cancellable = searching || tracked.status === 'accepted';
  const payable =
    tracked.paymentStatus === 'unpaid' &&
    tracked.status !== 'cancelled' &&
    tracked.status !== 'declined' &&
    tracked.paymentMethod === 'libpay';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MotionView preset="fadeDown" style={styles.header}>
        <Text style={styles.backLink} onPress={onBack}>
          ← My deliveries
        </Text>
        <Text style={styles.title}>{STATUS_HEADLINE[tracked.status] ?? tracked.status}</Text>
        <Text style={styles.subtitle}>Delivery {tracked.id.slice(-6)}</Text>
      </MotionView>

      {lastError && (
        <Text style={styles.error} onPress={clearError}>
          {lastError} (tap to dismiss)
        </Text>
      )}

      <MotionView preset="fadeUp" delay={40}>
        <BentoCard span="full" title="Progress">
          <StatusStepper status={tracked.status} perspective="customer" />
        </BentoCard>
      </MotionView>

      <MotionView preset="scaleIn" delay={80}>
        <BentoCard span="full" title="Live rider location" style={styles.mapCard}>
          {searching && !riderFix ? (
            <View style={styles.searching}>
              <View style={styles.searchingDotWrap}>
                <Pulse color={colors.primary} size={16} />
                <View style={styles.searchingDot} />
              </View>
              <Text style={styles.searchingText}>
                {tracked.requestedRiderId
                  ? 'Waiting for your chosen rider to accept…'
                  : 'Broadcasting your request to nearby motorcyclists…'}
              </Text>
            </View>
          ) : (
            <LiveMap
              fix={riderFix}
              fallbackCenter={tracked.pickup.point}
              initialZoom={14}
              pins={pins}
              style={styles.map}
            />
          )}
        </BentoCard>
      </MotionView>

      {tracked.rider && (
        <MotionView preset="fadeUp" delay={120}>
          <BentoCard span="full" title="Your motorcyclist">
            <View style={styles.riderRow}>
              <View style={styles.riderAvatar}>
                <Text style={styles.riderAvatarText}>
                  {tracked.rider.fullName[0]?.toUpperCase()}
                </Text>
              </View>
              <View style={styles.riderInfo}>
                <Text style={styles.riderName}>{tracked.rider.fullName}</Text>
                <Text style={styles.riderMeta}>
                  ★ {tracked.rider.rating.toFixed(1)} · Plate {tracked.rider.plateNumber}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.callButton}
                onPress={() => void callPhone(tracked.rider!.phone)}>
                <Text style={styles.callLabel}>Call</Text>
              </TouchableOpacity>
            </View>
          </BentoCard>
        </MotionView>
      )}

      <MotionView preset="fadeUp" delay={160}>
        <BentoCard span="full" title="Fare & commission">
          <View style={styles.fareRow}>
            <Text style={styles.fare}>{formatMoney(tracked.fee, tracked.currency)}</Text>
            <Text style={styles.fareMeta}>
              {tracked.distanceKm} km ·{' '}
              {tracked.paymentMethod === 'libpay' ? 'LibPay wallet' : 'cash on delivery'} ·{' '}
              {tracked.paymentStatus}
            </Text>
          </View>
          <View style={styles.breakdown}>
            <View style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>Rider commission</Text>
              <Text style={styles.breakdownValue}>
                {formatMoney(tracked.riderCommission, tracked.currency)}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={styles.breakdownLabel}>Platform commission</Text>
              <Text style={styles.breakdownValue}>
                {formatMoney(tracked.platformCommission, tracked.currency)}
              </Text>
            </View>
            {tracked.paymentTransactionId && (
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>Transaction</Text>
                <Text style={styles.breakdownValue}>{tracked.paymentTransactionId}</Text>
              </View>
            )}
          </View>
        </BentoCard>
      </MotionView>

      <View style={styles.actions}>
        {payable && (
          <PrimaryButton
            label={`Pay ${formatMoney(tracked.fee, tracked.currency)} with LibPay`}
            variant="success"
            loading={paying}
            onPress={() => void pay('libpay')}
          />
        )}
        {cancellable && (
          <PrimaryButton
            label="Cancel delivery"
            variant="danger"
            loading={cancelling}
            onPress={() => void cancelTracked()}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  backLink: {
    ...typography.body,
    color: colors.primary,
    fontWeight: '600',
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  mapCard: {
    padding: spacing.sm,
  },
  map: {
    height: 260,
  },
  searching: {
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  searchingDotWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchingDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  searchingText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  riderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderAvatarText: {
    ...typography.heading,
    color: colors.primary,
  },
  riderInfo: {
    flex: 1,
  },
  riderName: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  riderMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  callButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  callLabel: {
    ...typography.body,
    fontWeight: '700',
    color: colors.textInverse,
  },
  fareRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  fare: {
    ...typography.stat,
    color: colors.textPrimary,
  },
  fareMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  breakdown: {
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  breakdownValue: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  actions: {
    gap: spacing.md,
  },
  empty: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  emptyTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  emptyButton: {
    alignSelf: 'stretch',
  },
});
