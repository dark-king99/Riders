import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {BentoCard} from '../components/BentoCard';
import {BentoGrid} from '../components/BentoGrid';
import {LiveMap} from '../components/LiveMap';
import {MotionView} from '../components/motion';
import {PrimaryButton} from '../components/PrimaryButton';
import {StatusStepper} from '../components/StatusStepper';
import {formatMoney} from '../config';
import {callPhone} from '../services/contact';
import {navigateTo} from '../services/mapNavigation';
import {useRider} from '../store/RiderContext';
import {colors, spacing, typography} from '../theme';
import type {DeliveryStatus} from '../types';

interface ActiveDeliveryScreenProps {
  onBack: () => void;
}

/** Per-status primary action shown at the bottom of the screen. */
const NEXT_ACTION: Partial<
  Record<DeliveryStatus, {label: string; next: DeliveryStatus}>
> = {
  accepted: {label: 'Confirm pickup', next: 'picked_up'},
  picked_up: {label: 'Start trip to drop-off', next: 'in_transit'},
};

export function ActiveDeliveryScreen({onBack}: ActiveDeliveryScreenProps) {
  const {
    activeDelivery,
    location,
    settlingPayment,
    updatingStatus,
    lastError,
    clearError,
    updateStatus,
    completeDelivery,
  } = useRider();

  if (!activeDelivery) {
    return (
      <View style={styles.empty}>
        <MotionView preset="scaleIn">
          <Text style={styles.emptyTitle}>No active delivery</Text>
          <Text style={styles.emptyHint}>
            Delivery completed and commission settled via LibPay.
          </Text>
          <PrimaryButton label="Back to dashboard" onPress={onBack} style={styles.emptyButton} />
        </MotionView>
      </View>
    );
  }

  const beforePickup =
    activeDelivery.status === 'accepted' || activeDelivery.status === 'pending';
  const target = beforePickup ? activeDelivery.pickup : activeDelivery.dropoff;
  const action = NEXT_ACTION[activeDelivery.status];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MotionView preset="fadeDown" style={styles.header}>
        <Text style={styles.backLink} onPress={onBack}>
          ← Dashboard
        </Text>
        <Text style={styles.title}>Delivery {activeDelivery.id.slice(-6)}</Text>
      </MotionView>

      <BentoGrid>
        <MotionView preset="fadeUp" delay={40} style={styles.fullTile}>
          <BentoCard span="full" title="Status">
            <StatusStepper status={activeDelivery.status} />
          </BentoCard>
        </MotionView>

        <MotionView preset="scaleIn" delay={80} style={styles.fullTile}>
          <BentoCard span="full" title="Route" style={styles.mapCard}>
            <LiveMap
              fix={location}
              fallbackCenter={target.point}
              initialZoom={14}
              pins={[
                {
                  id: 'pickup',
                  point: activeDelivery.pickup.point,
                  color: colors.primary,
                  label: 'Pickup',
                },
                {
                  id: 'dropoff',
                  point: activeDelivery.dropoff.point,
                  color: colors.success,
                  label: 'Drop-off',
                },
              ]}
              style={styles.map}
            />
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={120} style={styles.fullTile}>
          <BentoCard span="full" title={beforePickup ? 'Next stop — pickup' : 'Next stop — drop-off'}>
            <Text style={styles.address}>{target.address}</Text>
            <TouchableOpacity onPress={() => void callPhone(target.contactPhone)}>
              <Text style={styles.contact}>
                {target.contactName} · {target.contactPhone} · tap to call
              </Text>
            </TouchableOpacity>
            <PrimaryButton
              label="Navigate"
              onPress={() => void navigateTo(target.point, target.address)}
              style={styles.navigateButton}
            />
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={160} style={styles.halfTile}>
          <BentoCard title="Your commission">
            <Text style={styles.stat}>{formatMoney(activeDelivery.riderCommission)}</Text>
            <Text style={styles.statHint}>
              {activeDelivery.paymentMethod === 'cash'
                ? 'collect cash on drop-off'
                : 'paid via LibPay on completion'}
            </Text>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={200} style={styles.halfTile}>
          <BentoCard title="Trip">
            <Text style={styles.stat}>{activeDelivery.distanceKm} km</Text>
            <Text style={styles.statHint}>fee {formatMoney(activeDelivery.fee)}</Text>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={240} style={styles.fullTile}>
          <BentoCard span="full" title="Package">
            <Text style={styles.note}>{activeDelivery.packageNote}</Text>
          </BentoCard>
        </MotionView>
      </BentoGrid>

      {lastError && (
        <Text style={styles.error} onPress={clearError}>
          {lastError} (tap to dismiss)
        </Text>
      )}

      {action ? (
        <PrimaryButton
          label={action.label}
          loading={updatingStatus}
          onPress={() => void updateStatus(action.next)}
        />
      ) : (
        <PrimaryButton
          label={settlingPayment ? 'Settling with LibPay…' : 'Complete & collect payment'}
          variant="success"
          loading={settlingPayment}
          onPress={() => void completeDelivery()}
        />
      )}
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
  fullTile: {
    width: '100%',
  },
  halfTile: {
    flexGrow: 1,
    flexBasis: '44%',
  },
  mapCard: {
    padding: spacing.sm,
  },
  map: {
    height: 220,
  },
  address: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  contact: {
    ...typography.caption,
    color: colors.primary,
    marginTop: 2,
  },
  navigateButton: {
    marginTop: spacing.md,
  },
  stat: {
    ...typography.stat,
    color: colors.textPrimary,
  },
  statHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  note: {
    ...typography.body,
    color: colors.textPrimary,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: spacing.sm,
    padding: spacing.md,
  },
  empty: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyTitle: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptyHint: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  emptyButton: {
    marginTop: spacing.lg,
    alignSelf: 'stretch',
  },
});
