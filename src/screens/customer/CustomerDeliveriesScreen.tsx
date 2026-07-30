import React, {useEffect, useState} from 'react';
import {FlatList, RefreshControl, StyleSheet, Text, View} from 'react-native';
import {MotionView, PressableScale} from '../../components/motion';
import {formatMoney} from '../../config';
import {useCustomer} from '../../store/CustomerContext';
import {colors, radius, spacing, typography} from '../../theme';
import type {Delivery, DeliveryStatus} from '../../types';

interface CustomerDeliveriesScreenProps {
  onBack: () => void;
  onOpenDelivery: (deliveryId: string) => void;
}

const STATUS_COLORS: Partial<Record<DeliveryStatus, {color: string; background: string}>> = {
  searching: {color: colors.warning, background: colors.warningSoft},
  pending: {color: colors.warning, background: colors.warningSoft},
  accepted: {color: colors.primary, background: colors.primarySoft},
  picked_up: {color: colors.primary, background: colors.primarySoft},
  in_transit: {color: colors.primary, background: colors.primarySoft},
  delivered: {color: colors.success, background: colors.successSoft},
  completed: {color: colors.success, background: colors.successSoft},
  cancelled: {color: colors.danger, background: colors.dangerSoft},
  declined: {color: colors.danger, background: colors.dangerSoft},
};

function DeliveryRow({
  item,
  index,
  onPress,
}: {
  item: Delivery;
  index: number;
  onPress: () => void;
}) {
  const badge = STATUS_COLORS[item.status] ?? {
    color: colors.textSecondary,
    background: colors.border,
  };
  return (
    <MotionView preset="fadeUp" delay={Math.min(index * 40, 320)}>
      <PressableScale onPress={onPress}>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.rowAddress} numberOfLines={1}>
              {item.dropoff.address}
            </Text>
            <Text style={styles.rowMeta}>
              {new Date(item.createdAt).toLocaleDateString([], {
                month: 'short',
                day: 'numeric',
              })}{' '}
              · {item.distanceKm} km · {item.rider?.fullName ?? 'no rider yet'}
            </Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={styles.rowAmount}>{formatMoney(item.fee, item.currency)}</Text>
            <View style={[styles.badge, {backgroundColor: badge.background}]}>
              <Text style={[styles.badgeText, {color: badge.color}]}>
                {item.status.replace('_', ' ')}
              </Text>
            </View>
          </View>
        </View>
      </PressableScale>
    </MotionView>
  );
}

/** The customer's delivery history and anything currently in flight. */
export function CustomerDeliveriesScreen({onBack, onOpenDelivery}: CustomerDeliveriesScreenProps) {
  const {deliveries, loadingDeliveries, lastError, clearError, loadDeliveries} = useCustomer();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadDeliveries();
  }, [loadDeliveries]);

  const refresh = async () => {
    setRefreshing(true);
    await loadDeliveries();
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={deliveries}
        keyExtractor={item => item.id}
        renderItem={({item, index}) => (
          <DeliveryRow item={item} index={index} onPress={() => onOpenDelivery(item.id)} />
        )}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <MotionView preset="fadeDown" style={styles.headerBlock}>
            <Text style={styles.backLink} onPress={onBack}>
              ← New request
            </Text>
            <Text style={styles.title}>My deliveries</Text>
            {lastError && (
              <Text style={styles.error} onPress={clearError}>
                {lastError} (tap to dismiss)
              </Text>
            )}
          </MotionView>
        }
        ListEmptyComponent={
          !loadingDeliveries ? (
            <Text style={styles.empty}>
              No deliveries yet. Request a pickup and it will show up here with live tracking.
            </Text>
          ) : null
        }
      />
    </View>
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
  },
  headerBlock: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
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
  error: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  rowText: {
    flex: 1,
  },
  rowAddress: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  rowAmount: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  badge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  empty: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
});
