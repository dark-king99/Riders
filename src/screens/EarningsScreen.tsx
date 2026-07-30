import React, {useState} from 'react';
import {FlatList, RefreshControl, StyleSheet, Text, View} from 'react-native';
import {BentoCard} from '../components/BentoCard';
import {BentoGrid} from '../components/BentoGrid';
import {formatMoney} from '../config';
import {useRider} from '../store/RiderContext';
import {colors, radius, spacing, typography} from '../theme';
import type {CompletedDelivery} from '../types';

interface EarningsScreenProps {
  onBack: () => void;
}

function HistoryRow({item}: {item: CompletedDelivery}) {
  const time = new Date(item.completedAt);
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowAddress}>{item.dropoffAddress}</Text>
        <Text style={styles.rowMeta}>
          {time.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})} ·{' '}
          {item.distanceKm} km
          {item.paymentTransactionId ? ` · ${item.paymentTransactionId}` : ''}
        </Text>
      </View>
      <Text style={styles.rowAmount}>+{formatMoney(item.commissionEarned)}</Text>
    </View>
  );
}

export function EarningsScreen({onBack}: EarningsScreenProps) {
  const {earnings, history, wallet, refreshHistory} = useRider();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await refreshHistory();
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={history}
        keyExtractor={item => item.id}
        renderItem={HistoryRow}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <Text style={styles.backLink} onPress={onBack}>
              ← Dashboard
            </Text>
            <Text style={styles.title}>Earnings</Text>
            <BentoGrid>
              <BentoCard title="Today">
                <Text style={styles.stat}>{formatMoney(earnings.todayTotal)}</Text>
                <Text style={styles.statHint}>{earnings.deliveriesToday} deliveries</Text>
              </BentoCard>
              <BentoCard title="Last 7 days">
                <Text style={styles.stat}>{formatMoney(earnings.weekTotal)}</Text>
                <Text style={styles.statHint}>
                  {Math.round(earnings.commissionRate * 100)}% commission rate
                </Text>
              </BentoCard>
              <BentoCard span="full" title="LibPay wallet balance">
                <Text style={styles.stat}>
                  {wallet ? formatMoney(wallet.balance, wallet.currency) : '—'}
                </Text>
                <Text style={styles.statHint}>
                  commissions settle here automatically · pull down to refresh
                </Text>
              </BentoCard>
            </BentoGrid>
            <Text style={styles.sectionTitle}>Completed deliveries</Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            No completed deliveries yet. Go online and accept a request to start earning.
          </Text>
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
    gap: spacing.lg,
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
  sectionTitle: {
    ...typography.heading,
    color: colors.textPrimary,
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
  rowAmount: {
    ...typography.heading,
    color: colors.success,
  },
  empty: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
});
