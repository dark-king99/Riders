import React from 'react';
import {ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';
import {BentoCard} from '../components/BentoCard';
import {BentoGrid} from '../components/BentoGrid';
import {Hero} from '../components/Hero';
import {MotionView, Pulse} from '../components/motion';
import {Pill, pillPresets} from '../components/Pill';
import {formatMoney} from '../config';
import {useRider} from '../store/RiderContext';
import {colors, radius, spacing, typography} from '../theme';

interface DashboardScreenProps {
  onOpenActiveDelivery: () => void;
  onOpenEarnings: () => void;
  onOpenTracking: () => void;
  onOpenProfile: () => void;
}

function initials(name: string | undefined): string {
  if (!name) {
    return '·';
  }
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Rider home: availability, live GPS, earnings and the active job. */
export function DashboardScreen({
  onOpenActiveDelivery,
  onOpenEarnings,
  onOpenTracking,
  onOpenProfile,
}: DashboardScreenProps) {
  const {
    availability,
    availabilityBusy,
    location,
    gpsDevice,
    activeDelivery,
    earnings,
    history,
    profile,
    wallet,
    lastError,
    clearError,
    goOnline,
    goOffline,
  } = useRider();
  const online = availability === 'online';

  const gpsConnected = gpsDevice.state === 'connected';
  const gpsStatusLine = (() => {
    switch (gpsDevice.state) {
      case 'connected':
        return gpsDevice.source === 'tracker'
          ? `${gpsDevice.satellites} satellites · ${(location?.speedKmh ?? 0).toFixed(0)} km/h`
          : `${(location?.speedKmh ?? 0).toFixed(0)} km/h · tap for live map`;
      case 'connecting':
        return 'Acquiring GPS signal…';
      case 'error':
        return gpsDevice.error ?? 'GPS error';
      default:
        return 'GPS idle — go online or open the map';
    }
  })();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MotionView preset="fadeDown">
        <Hero>
          <View style={styles.heroTop}>
            <Text style={styles.brand}>DL's Metro</Text>
            <TouchableOpacity style={styles.avatar} onPress={onOpenProfile} activeOpacity={0.8}>
              <Text style={styles.avatarText}>{initials(profile?.fullName)}</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.greeting}>{profile?.fullName ?? 'Rider'}</Text>
          <Text style={styles.subGreeting}>
            {online ? 'You are receiving delivery requests' : 'Go online to start earning'}
          </Text>
          <View style={styles.heroPill}>
            <Pill {...(online ? pillPresets.online : pillPresets.offline)} />
          </View>
        </Hero>
      </MotionView>

      {lastError && (
        <MotionView preset="fadeDown">
          <TouchableOpacity style={styles.errorBanner} onPress={clearError} activeOpacity={0.9}>
            <Text style={styles.errorText}>{lastError}</Text>
            <Text style={styles.errorDismiss}>Dismiss</Text>
          </TouchableOpacity>
        </MotionView>
      )}

      <BentoGrid>
        <MotionView preset="fadeUp" delay={40} style={styles.fullTile}>
          <BentoCard span="full" title="Availability">
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextWrap}>
                <Text style={styles.toggleTitle}>
                  {availabilityBusy ? 'Updating…' : online ? 'Online' : 'Offline'}
                </Text>
                <Text style={styles.toggleHint}>
                  {online
                    ? 'GPS tracking is active. Toggle off to stop new requests.'
                    : 'You will not receive delivery requests while offline.'}
                </Text>
              </View>
              <Switch
                value={online}
                disabled={availabilityBusy}
                onValueChange={value => (value ? void goOnline() : void goOffline())}
                trackColor={{false: colors.border, true: colors.successSoft}}
                thumbColor={online ? colors.success : colors.offline}
              />
            </View>
          </BentoCard>
        </MotionView>

        {activeDelivery && (
          <MotionView preset="scaleIn" delay={80} style={styles.fullTile}>
            <BentoCard span="full" title="Active delivery" onPress={onOpenActiveDelivery}>
              <Text style={styles.activeAddress}>{activeDelivery.dropoff.address}</Text>
              <Text style={styles.activeMeta}>
                {activeDelivery.status.replace('_', ' ')} · {activeDelivery.distanceKm} km ·{' '}
                {formatMoney(activeDelivery.riderCommission)}
              </Text>
              <Text style={styles.activeCta}>Tap to manage →</Text>
            </BentoCard>
          </MotionView>
        )}

        <MotionView preset="fadeUp" delay={120} style={styles.fullTile}>
          <BentoCard span="full" title="Live GPS tracking" onPress={onOpenTracking}>
            <View style={styles.gpsRow}>
              <View style={styles.gpsIndicator}>
                <Pulse color={gpsConnected ? colors.success : colors.offline} size={12} active={gpsConnected} />
                <View
                  style={[
                    styles.gpsDot,
                    {backgroundColor: gpsConnected ? colors.success : colors.offline},
                  ]}
                />
              </View>
              <View style={styles.gpsTextWrap}>
                <Text style={styles.gpsCoords}>
                  {gpsConnected && location
                    ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`
                    : 'No fix yet'}
                </Text>
                <Text style={[styles.statHint, gpsDevice.state === 'error' && styles.gpsError]}>
                  {gpsStatusLine}
                </Text>
              </View>
              <Text style={styles.activeCta}>Map →</Text>
            </View>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={160} style={styles.halfTile}>
          <BentoCard title="Today's earnings" onPress={onOpenEarnings}>
            <Text style={styles.stat}>{formatMoney(earnings.todayTotal)}</Text>
            <Text style={styles.statHint}>{earnings.deliveriesToday} deliveries</Text>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={200} style={styles.halfTile}>
          <BentoCard title="Commission">
            <Text style={styles.stat}>{Math.round(earnings.commissionRate * 100)}%</Text>
            <Text style={styles.statHint}>of every delivery fee</Text>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={240} style={styles.halfTile}>
          <BentoCard title="LibPay wallet" onPress={onOpenProfile}>
            <Text style={styles.stat}>
              {wallet ? formatMoney(wallet.balance, wallet.currency) : '—'}
            </Text>
            <Text style={styles.statHint}>linked to super app</Text>
          </BentoCard>
        </MotionView>

        <MotionView preset="fadeUp" delay={280} style={styles.halfTile}>
          <BentoCard title="This week">
            <Text style={styles.stat}>{formatMoney(earnings.weekTotal)}</Text>
            <Text style={styles.statHint}>{history.length} total completed</Text>
          </BentoCard>
        </MotionView>
      </BentoGrid>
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
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  brand: {
    ...typography.overline,
    color: colors.primaryBright,
    textTransform: 'uppercase',
  },
  greeting: {
    ...typography.display,
    color: colors.textInverse,
  },
  subGreeting: {
    ...typography.body,
    color: colors.textOnDark,
    marginTop: 4,
  },
  heroPill: {
    marginTop: spacing.lg,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.primaryBright,
  },
  avatarText: {
    ...typography.heading,
    color: colors.textInverse,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
  errorDismiss: {
    ...typography.caption,
    color: colors.danger,
    fontWeight: '700',
  },
  fullTile: {
    width: '100%',
  },
  halfTile: {
    flexGrow: 1,
    flexBasis: '44%',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.lg,
  },
  toggleTextWrap: {
    flex: 1,
  },
  toggleTitle: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  toggleHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  activeAddress: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  activeMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  activeCta: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    marginTop: spacing.sm,
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  gpsIndicator: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  gpsTextWrap: {
    flex: 1,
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
  gpsCoords: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  gpsError: {
    color: colors.danger,
  },
});
