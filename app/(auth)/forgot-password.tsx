import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Wordmark } from '@/components/Wordmark';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';

export default function ForgotPasswordScreen() {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const onSubmit = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      // On web, redirect back into this same deployment. On native there's no
      // browser to land in, so this falls back to the app's own URL scheme --
      // opening the reset link then requires the OS to hand that link to the
      // app itself (not fully wired here; web is the primary reset path).
      const redirectTo =
        Platform.OS === 'web' ? `${window.location.origin}/reset-password` : Linking.createURL('/reset-password');
      await sendPasswordReset(email.trim(), redirectTo);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send reset email');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sent) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Wordmark height={44} />
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>
            If an account exists for {email}, we&apos;ve sent a link to reset your password.
          </Text>
          <Link href="/(auth)/sign-in" style={styles.link}>
            <Text style={styles.linkText}>Back to sign in</Text>
          </Link>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Wordmark height={44} />
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.subtitle}>
          Enter your email and we&apos;ll send you a link to set a new password.
        </Text>

        <View style={styles.form}>
          <TextField
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Button
            label="Send reset link"
            onPress={onSubmit}
            loading={isSubmitting}
            disabled={!email}
            style={styles.submitButton}
          />
        </View>

        <Link href="/(auth)/sign-in" style={styles.link}>
          <Text style={styles.linkText}>Back to sign in</Text>
        </Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h2,
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  form: {
    alignSelf: 'stretch',
    gap: Spacing.md,
  },
  submitButton: {
    marginTop: Spacing.xs,
  },
  error: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.danger,
  },
  link: {
    marginTop: Spacing.xs,
    alignSelf: 'center',
  },
  linkText: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.small,
    color: Colors.gold,
  },
});
