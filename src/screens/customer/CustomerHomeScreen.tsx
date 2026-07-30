import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {BentoCard} from '../../components/BentoCard';
import {FormField} from '../../components/FormField';
import {Hero} from '../../components/Hero';
import {MotionView, PressableScale} from '../../components/motion';
import {PrimaryButton} from '../../components/PrimaryButton';
import {formatMoney} from '../../config';
import {useCustomer} from '../../store/CustomerContext';
import {useSession} from '../../store/SessionContext';
import {colors, radius, spacing, typography} from '../../theme';
import type {NearbyRider, PaymentMethod} from '../../types';

interface CustomerHomeScreenProps {
  onOpenDeliveries: () => void;
  /** Called with the created delivery id so the shell opens tracking. */
  onRequestCreated: (deliveryId: string) => void;
}

/**
 * Customer home: request a pickup & delivery — from any nearby
 * motorcyclist or a specific one — with a fare quote and commission
 * breakdown before confirming, and a simple LibPay/cash payment choice.
 */
export function CustomerHomeScreen({onOpenDeliveries, onRequestCreated}: CustomerHomeScreenProps) {
  const {account, setMode, signOut} = useSession();
  const {
    quote,
    quoting,
    nearbyRiders,
    loadingRiders,
    creating,
    lastError,
    clearError,
    getQuote,
    clearQuote,
    loadNearbyRiders,
    submitRequest,
  } = useCustomer();

  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupContact, setPickupContact] = useState(account?.fullName ?? '');
  const [pickupPhone, setPickupPhone] = useState(account?.phone ?? '');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [dropoffContact, setDropoffContact] = useState('');
  const [dropoffPhone, setDropoffPhone] = useState('');
  const [packageNote, setPackageNote] = useState('');
  const [riderChoice, setRiderChoice] = useState<'any' | 'specific'>('any');
  const [selectedRider, setSelectedRider] = useState<NearbyRider | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('libpay');

  useEffect(() => {
    if (riderChoice === 'specific' && nearbyRiders.length === 0) {
      void loadNearbyRiders();
    }
  }, [riderChoice, nearbyRiders.length, loadNearbyRiders]);

  const stops = {
    pickup: {
      address: pickupAddress.trim(),
      contactName: pickupContact.trim(),
      contactPhone: pickupPhone.trim(),
    },
    dropoff: {
      address: dropoffAddress.trim(),
      contactName: dropoffContact.trim(),
      contactPhone: dropoffPhone.trim(),
    },
  };
  const formComplete =
    stops.pickup.address.length > 3 &&
    stops.dropoff.address.length > 3 &&
    stops.pickup.contactName.length > 0 &&
    stops.dropoff.contactName.length > 0 &&
    stops.pickup.contactPhone.length > 5 &&
    stops.dropoff.contactPhone.length > 5;
  const riderReady = riderChoice === 'any' || selectedRider !== null;

  const handleQuote = () => void getQuote(stops);

  const handleSubmit = async () => {
    const delivery = await submitRequest({
      ...stops,
      packageNote: packageNote.trim() || 'No package notes',
      paymentMethod,
      riderId: riderChoice === 'specific' ? selectedRider?.id : undefined,
    });
    if (delivery) {
      onRequestCreated(delivery.id);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MotionView preset="fadeDown">
        <Hero>
          <View style={styles.heroTop}>
            <Text style={styles.brand}>DL's Metro</Text>
            <TouchableOpacity onPress={onOpenDeliveries}>
              <Text style={styles.heroLink}>My deliveries →</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.greeting}>Send a package</Text>
          <Text style={styles.subGreeting}>
            Motorcycle pickup & delivery, paid with LibPay
          </Text>
        </Hero>
      </MotionView>

      {lastError && (
        <MotionView preset="fadeDown">
          <Text style={styles.error} onPress={clearError}>
            {lastError} (tap to dismiss)
          </Text>
        </MotionView>
      )}

      <MotionView preset="fadeUp" delay={40}>
        <BentoCard span="full" title="Pickup">
          <View style={styles.form}>
            <FormField label="Address" value={pickupAddress} onChangeText={setPickupAddress} placeholder="e.g. Benson Street, Monrovia" />
            <View style={styles.formRow}>
              <FormField label="Contact name" value={pickupContact} onChangeText={setPickupContact} style={styles.formHalf} autoCapitalize="words" />
              <FormField label="Contact phone" value={pickupPhone} onChangeText={setPickupPhone} style={styles.formHalf} keyboardType="phone-pad" />
            </View>
          </View>
        </BentoCard>
      </MotionView>

      <MotionView preset="fadeUp" delay={80}>
        <BentoCard span="full" title="Drop-off">
          <View style={styles.form}>
            <FormField label="Address" value={dropoffAddress} onChangeText={setDropoffAddress} placeholder="e.g. Sinkor 12th Street" />
            <View style={styles.formRow}>
              <FormField label="Contact name" value={dropoffContact} onChangeText={setDropoffContact} style={styles.formHalf} autoCapitalize="words" />
              <FormField label="Contact phone" value={dropoffPhone} onChangeText={setDropoffPhone} style={styles.formHalf} keyboardType="phone-pad" />
            </View>
            <FormField label="Package notes" value={packageNote} onChangeText={setPackageNote} placeholder="Fragile, keep upright…" multiline />
          </View>
        </BentoCard>
      </MotionView>

      <MotionView preset="fadeUp" delay={120}>
        <BentoCard span="full" title="Motorcyclist">
          <View style={styles.choiceRow}>
            {(
              [
                {key: 'any', label: 'Any nearby rider'},
                {key: 'specific', label: 'Choose a rider'},
              ] as const
            ).map(option => (
              <PressableScale
                key={option.key}
                onPress={() => setRiderChoice(option.key)}
                style={styles.choiceWrap}>
                <View
                  style={[styles.choice, riderChoice === option.key && styles.choiceActive]}>
                  <Text
                    style={[
                      styles.choiceLabel,
                      riderChoice === option.key && styles.choiceLabelActive,
                    ]}>
                    {option.label}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </View>

          {riderChoice === 'specific' && (
            <View style={styles.riderList}>
              {loadingRiders && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.loadingText}>Finding riders near you…</Text>
                </View>
              )}
              {!loadingRiders && nearbyRiders.length === 0 && (
                <Text style={styles.emptyRiders}>
                  No riders available right now.{' '}
                  <Text style={styles.link} onPress={() => void loadNearbyRiders()}>
                    Retry
                  </Text>
                </Text>
              )}
              {nearbyRiders.map((rider, i) => {
                const selected = selectedRider?.id === rider.id;
                return (
                  <MotionView key={rider.id} preset="fadeUp" delay={i * 50}>
                    <PressableScale onPress={() => setSelectedRider(rider)}>
                      <View style={[styles.riderRow, selected && styles.riderRowSelected]}>
                        <View style={styles.riderAvatar}>
                          <Text style={styles.riderAvatarText}>
                            {rider.fullName[0]?.toUpperCase() ?? '?'}
                          </Text>
                        </View>
                        <View style={styles.riderInfo}>
                          <Text style={styles.riderName}>{rider.fullName}</Text>
                          <Text style={styles.riderMeta}>
                            ★ {rider.rating.toFixed(1)} · {rider.totalDeliveries} trips ·{' '}
                            {rider.distanceKm.toFixed(1)} km away
                          </Text>
                          <Text style={styles.riderMeta}>
                            {rider.motorcycle.color} {rider.motorcycle.make}{' '}
                            {rider.motorcycle.model} · {rider.motorcycle.plateNumber}
                          </Text>
                        </View>
                        <View style={[styles.radio, selected && styles.radioSelected]} />
                      </View>
                    </PressableScale>
                  </MotionView>
                );
              })}
            </View>
          )}
        </BentoCard>
      </MotionView>

      <MotionView preset="fadeUp" delay={160}>
        <BentoCard span="full" title="Payment">
          <View style={styles.choiceRow}>
            {(
              [
                {key: 'libpay', label: 'LibPay wallet'},
                {key: 'cash', label: 'Cash on delivery'},
              ] as const
            ).map(option => (
              <PressableScale
                key={option.key}
                onPress={() => setPaymentMethod(option.key)}
                style={styles.choiceWrap}>
                <View
                  style={[styles.choice, paymentMethod === option.key && styles.choiceActive]}>
                  <Text
                    style={[
                      styles.choiceLabel,
                      paymentMethod === option.key && styles.choiceLabelActive,
                    ]}>
                    {option.label}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </View>
        </BentoCard>
      </MotionView>

      {quote && (
        <MotionView preset="scaleIn">
          <BentoCard span="full" title="Fare quote">
            <View style={styles.quoteRow}>
              <Text style={styles.quoteFee}>{formatMoney(quote.fee, quote.currency)}</Text>
              <Text style={styles.quoteMeta}>
                {quote.distanceKm.toFixed(1)} km · ~{quote.etaMinutes} min
              </Text>
            </View>
            <View style={styles.breakdown}>
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>Rider commission</Text>
                <Text style={styles.breakdownValue}>
                  {formatMoney(quote.riderCommission, quote.currency)}
                </Text>
              </View>
              <View style={styles.breakdownRow}>
                <Text style={styles.breakdownLabel}>Platform commission</Text>
                <Text style={styles.breakdownValue}>
                  {formatMoney(quote.platformCommission, quote.currency)}
                </Text>
              </View>
            </View>
            <Text style={styles.link} onPress={clearQuote}>
              Edit request
            </Text>
          </BentoCard>
        </MotionView>
      )}

      {quote ? (
        <PrimaryButton
          label={
            riderChoice === 'specific' && selectedRider
              ? `Request ${selectedRider.fullName.split(' ')[0]}`
              : 'Request any nearby rider'
          }
          variant="success"
          disabled={!riderReady}
          loading={creating}
          onPress={() => void handleSubmit()}
        />
      ) : (
        <PrimaryButton
          label="Get fare quote"
          disabled={!formComplete}
          loading={quoting}
          onPress={handleQuote}
        />
      )}

      <View style={styles.footer}>
        {account?.roles.includes('rider') && (
          <Text style={styles.link} onPress={() => setMode('rider')}>
            Switch to rider mode
          </Text>
        )}
        <Text style={[styles.link, styles.signOut]} onPress={() => void signOut()}>
          Sign out
        </Text>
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
  heroLink: {
    ...typography.caption,
    color: colors.textOnDark,
    fontWeight: '600',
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
  link: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  form: {
    gap: spacing.md,
  },
  formRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  formHalf: {
    flex: 1,
  },
  choiceRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  choiceWrap: {
    flex: 1,
  },
  choice: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  choiceActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  choiceLabel: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  choiceLabelActive: {
    color: colors.primary,
  },
  riderList: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  emptyRiders: {
    ...typography.body,
    color: colors.textSecondary,
    paddingVertical: spacing.md,
  },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  riderRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  riderAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
    gap: 1,
  },
  riderName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  riderMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.border,
  },
  radioSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  quoteRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  quoteFee: {
    ...typography.stat,
    color: colors.textPrimary,
  },
  quoteMeta: {
    ...typography.body,
    color: colors.textSecondary,
  },
  breakdown: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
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
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  signOut: {
    color: colors.danger,
  },
});
