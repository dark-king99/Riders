import React, {useEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {LiveMap, MapPin} from '../components/LiveMap';
import {MotionView} from '../components/motion';
import {PrimaryButton} from '../components/PrimaryButton';
import {useRider} from '../store/RiderContext';
import {colors, spacing, typography} from '../theme';

interface TrackingScreenProps {
  onBack: () => void;
}

/**
 * Full-screen live GPS tracking: the rider's exact position (moving or
 * stationary) on a street/satellite map, plus the active delivery's
 * pickup and drop-off pins when a job is in progress.
 */
export function TrackingScreen({onBack}: TrackingScreenProps) {
  const {location, gpsDevice, activeDelivery, connectGps} = useRider();

  // Make sure the GPS stream is running while this screen is open.
  useEffect(() => {
    if (gpsDevice.state === 'disconnected' || gpsDevice.state === 'error') {
      connectGps();
    }
    // Run once on mount; reconnect is offered via the button below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pins: MapPin[] = activeDelivery
    ? [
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
      ]
    : [];

  return (
    <View style={styles.screen}>
      <MotionView preset="fadeDown" style={styles.header}>
        <Text style={styles.backLink} onPress={onBack}>
          ← Dashboard
        </Text>
        <Text style={styles.title}>Live GPS</Text>
        <Text style={styles.subtitle}>
          {gpsDevice.state === 'connected'
            ? gpsDevice.source === 'tracker'
              ? `${gpsDevice.device?.name ?? 'Tracker'} · ${gpsDevice.satellites} satellites`
              : 'Phone GPS · high accuracy'
            : gpsDevice.state === 'connecting'
              ? 'Acquiring signal…'
              : gpsDevice.error ?? 'GPS is off'}
        </Text>
      </MotionView>

      <MotionView preset="scaleIn" delay={60} style={styles.mapWrap}>
        <LiveMap fix={location} pins={pins} initialZoom={16} style={styles.map} />
      </MotionView>

      {(gpsDevice.state === 'error' || gpsDevice.state === 'disconnected') && (
        <MotionView preset="fadeUp" style={styles.footer}>
          <PrimaryButton label="Reconnect GPS" onPress={connectGps} />
        </MotionView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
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
  mapWrap: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  footer: {
    paddingBottom: spacing.sm,
  },
});
