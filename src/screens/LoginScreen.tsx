import React, {useState} from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {FormField} from '../components/FormField';
import {MotionView} from '../components/motion';
import {PrimaryButton} from '../components/PrimaryButton';
import {CONFIG} from '../config';
import {useSession} from '../store/SessionContext';
import {colors, radius, shadow, spacing, typography} from '../theme';

/**
 * Sign in with the LibPay super-app account (phone + OTP). When this
 * module is embedded in the super app the host skips this screen by
 * calling `signInWithSuperApp` with its own token.
 */
export function LoginScreen() {
  const {busy, error, pendingOtp, startSignIn, confirmSignIn, signInWithSuperApp, clearError} =
    useSession();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');

  const awaitingCode = pendingOtp !== null;

  const handlePrimary = async () => {
    if (awaitingCode) {
      await confirmSignIn(phone.trim(), code.trim());
    } else {
      await startSignIn(phone.trim());
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MotionView preset="fadeDown" style={styles.brand}>
          <View style={styles.logo}>
            <Text style={styles.logoText}>DM</Text>
          </View>
          <Text style={styles.title}>DL's Metro</Text>
          <Text style={styles.subtitle}>
            Motorcycle pickup & delivery — one account across the LibPay super app
          </Text>
        </MotionView>

        {CONFIG.PREVIEW_MODE && (
          <MotionView preset="scaleIn" delay={40} style={styles.previewCard}>
            <Text style={styles.previewTitle}>Preview mode</Text>
            <Text style={styles.previewHint}>
              No backend configured — the app runs against an on-device simulated backend so
              you can explore everything.
            </Text>
            <PrimaryButton
              label="Skip sign-in & explore"
              loading={busy}
              onPress={() => void signInWithSuperApp('preview')}
            />
          </MotionView>
        )}

        <MotionView preset="fadeUp" delay={80} style={styles.card}>
          <FormField
            label="Phone number"
            value={phone}
            onChangeText={setPhone}
            placeholder="+231 77 000 0000"
            keyboardType="phone-pad"
            editable={!awaitingCode}
          />
          {awaitingCode && (
            <MotionView preset="fadeUp">
              <FormField
                label={`One-time code (sent by SMS, expires in ${pendingOtp.expiresInSeconds}s)`}
                value={code}
                onChangeText={setCode}
                placeholder="6-digit code"
                keyboardType="number-pad"
              />
            </MotionView>
          )}

          {error && (
            <Text style={styles.error} onPress={clearError}>
              {error} (tap to dismiss)
            </Text>
          )}

          <PrimaryButton
            label={awaitingCode ? 'Verify & sign in' : 'Send code'}
            loading={busy}
            disabled={awaitingCode ? code.trim().length < 4 : phone.trim().length < 6}
            onPress={() => void handlePrimary()}
          />
          {awaitingCode && (
            <PrimaryButton
              label="Use a different number"
              variant="ghost"
              onPress={() => void startSignIn(phone.trim())}
            />
          )}
        </MotionView>

        <MotionView preset="fade" delay={200}>
          <Text style={styles.footnote}>
            Opening from the LibPay app? You are signed in automatically with your existing
            account.
          </Text>
        </MotionView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xl,
  },
  brand: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary,
    ...shadow.md,
  },
  logoText: {
    ...typography.title,
    color: colors.primaryBright,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  previewCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: spacing.lg,
    gap: spacing.md,
  },
  previewTitle: {
    ...typography.heading,
    color: colors.primary,
  },
  previewHint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadow.md,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  footnote: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
