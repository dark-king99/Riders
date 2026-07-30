import React, {useEffect, useState} from 'react';
import {ActivityIndicator, ScrollView, StyleSheet, Text, View} from 'react-native';
import {BentoCard} from '../components/BentoCard';
import {BentoGrid} from '../components/BentoGrid';
import {FormField} from '../components/FormField';
import {MotionView} from '../components/motion';
import {Pill} from '../components/Pill';
import {PrimaryButton} from '../components/PrimaryButton';
import {formatMoney} from '../config';
import {useRider} from '../store/RiderContext';
import {useSession} from '../store/SessionContext';
import {colors, spacing, typography} from '../theme';
import type {VerificationStatus} from '../types';

interface ProfileScreenProps {
  onBack: () => void;
}

const VERIFICATION_PILL: Record<VerificationStatus, {label: string; color: string; backgroundColor: string}> = {
  verified: {label: 'Verified', color: colors.success, backgroundColor: colors.successSoft},
  pending: {label: 'Verification pending', color: colors.warning, backgroundColor: colors.warningSoft},
  rejected: {label: 'Verification rejected', color: colors.danger, backgroundColor: colors.dangerSoft},
  unverified: {label: 'Not verified', color: colors.textSecondary, backgroundColor: colors.border},
};

/**
 * Motorcyclist account profile. The identity is the LibPay super-app
 * account; motorcycle, license and payout wallet hang off it and are
 * saved back to the backend.
 */
export function ProfileScreen({onBack}: ProfileScreenProps) {
  const {profile, wallet, loadingProfile, lastError, refreshProfile, saveProfile, clearError} =
    useRider();
  const {account, signOut, setMode} = useSession();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) {
      return;
    }
    setFullName(profile.fullName);
    setLicenseNumber(profile.licenseNumber);
    setMake(profile.motorcycle.make);
    setModel(profile.motorcycle.model);
    setColor(profile.motorcycle.color);
    setPlateNumber(profile.motorcycle.plateNumber);
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    const ok = await saveProfile({
      fullName: fullName.trim(),
      licenseNumber: licenseNumber.trim(),
      motorcycle: {
        make: make.trim(),
        model: model.trim(),
        color: color.trim(),
        plateNumber: plateNumber.trim(),
        year: profile?.motorcycle.year,
      },
    });
    setSaving(false);
    if (ok) {
      setEditing(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <MotionView preset="fadeDown" style={styles.header}>
        <Text style={styles.backLink} onPress={onBack}>
          ← Dashboard
        </Text>
        <Text style={styles.title}>Rider profile</Text>
        <Text style={styles.subtitle}>
          Linked to LibPay account {profile?.libpayAccountId ?? account?.libpayAccountId ?? '—'}
        </Text>
      </MotionView>

      {lastError && (
        <Text style={styles.error} onPress={clearError}>
          {lastError} (tap to dismiss)
        </Text>
      )}

      {!profile && loadingProfile && (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.loadingText}>Loading profile…</Text>
        </View>
      )}

      {!profile && !loadingProfile && (
        <PrimaryButton label="Retry loading profile" onPress={() => void refreshProfile()} />
      )}

      {profile && (
        <>
          <MotionView preset="fadeUp" delay={40}>
            <BentoCard span="full" title="Identity">
              <View style={styles.identityRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {profile.fullName
                      .split(/\s+/)
                      .slice(0, 2)
                      .map(p => p[0]?.toUpperCase() ?? '')
                      .join('')}
                  </Text>
                </View>
                <View style={styles.identityText}>
                  <Text style={styles.name}>{profile.fullName}</Text>
                  <Text style={styles.meta}>{profile.phone}</Text>
                  <Text style={styles.meta}>
                    ★ {profile.rating.toFixed(1)} · {profile.totalDeliveries} deliveries · since{' '}
                    {profile.memberSince}
                  </Text>
                </View>
              </View>
              <View style={styles.pillRow}>
                <Pill {...VERIFICATION_PILL[profile.verification]} />
              </View>
            </BentoCard>
          </MotionView>

          <MotionView preset="fadeUp" delay={80}>
            <BentoGrid>
              <BentoCard title="LibPay wallet">
                <Text style={styles.stat}>
                  {wallet ? formatMoney(wallet.balance, wallet.currency) : '—'}
                </Text>
                <Text style={styles.meta}>settles automatically</Text>
              </BentoCard>
              <BentoCard title="Commission rate">
                <Text style={styles.stat}>{Math.round(profile.commissionRate * 100)}%</Text>
                <Text style={styles.meta}>of every delivery fee</Text>
              </BentoCard>
            </BentoGrid>
          </MotionView>

          <MotionView preset="fadeUp" delay={120}>
            <BentoCard span="full" title="Motorcycle & license">
              {editing ? (
                <View style={styles.form}>
                  <FormField label="Full name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
                  <FormField label="License number" value={licenseNumber} onChangeText={setLicenseNumber} autoCapitalize="characters" />
                  <View style={styles.formRow}>
                    <FormField label="Make" value={make} onChangeText={setMake} style={styles.formHalf} autoCapitalize="words" />
                    <FormField label="Model" value={model} onChangeText={setModel} style={styles.formHalf} autoCapitalize="words" />
                  </View>
                  <View style={styles.formRow}>
                    <FormField label="Color" value={color} onChangeText={setColor} style={styles.formHalf} autoCapitalize="words" />
                    <FormField label="Plate number" value={plateNumber} onChangeText={setPlateNumber} style={styles.formHalf} autoCapitalize="characters" />
                  </View>
                  <View style={styles.formRow}>
                    <PrimaryButton label="Cancel" variant="ghost" onPress={() => setEditing(false)} style={styles.formHalf} />
                    <PrimaryButton label="Save changes" loading={saving} onPress={() => void handleSave()} style={styles.formHalf} />
                  </View>
                </View>
              ) : (
                <View style={styles.form}>
                  <Text style={styles.vehicle}>
                    {profile.motorcycle.color} {profile.motorcycle.make} {profile.motorcycle.model}
                  </Text>
                  <Text style={styles.meta}>
                    Plate {profile.motorcycle.plateNumber} · License {profile.licenseNumber}
                  </Text>
                  <PrimaryButton label="Edit details" variant="ghost" onPress={() => setEditing(true)} />
                </View>
              )}
            </BentoCard>
          </MotionView>
        </>
      )}

      <MotionView preset="fadeUp" delay={160} style={styles.footer}>
        {account?.roles.includes('customer') && (
          <PrimaryButton
            label="Switch to customer mode"
            variant="ghost"
            onPress={() => setMode('customer')}
          />
        )}
        <PrimaryButton label="Sign out" variant="danger" onPress={() => void signOut()} />
      </MotionView>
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
    borderRadius: spacing.sm,
    padding: spacing.md,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.title,
    color: colors.primary,
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.heading,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pillRow: {
    marginTop: spacing.md,
  },
  stat: {
    ...typography.stat,
    color: colors.textPrimary,
  },
  vehicle: {
    ...typography.heading,
    color: colors.textPrimary,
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
  footer: {
    gap: spacing.md,
  },
});
