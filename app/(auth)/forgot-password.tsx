import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Wordmark } from '@/components/Wordmark';
import { Brand } from '@/constants/Brand';
import { useAuth } from '@/contexts/AuthProvider';
import { Fonts } from '@/constants/Fonts';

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
      <View style={styles.container}>
        <View style={styles.card}>
          <Wordmark height={36} />
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>
            If an account exists for {email}, we&apos;ve sent a link to reset your password.
          </Text>
          <Link href="/(auth)/sign-in" style={styles.link}>
            <Text style={styles.linkText}>Back to sign in</Text>
          </Link>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Wordmark height={36} />
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.subtitle}>
          Enter your email and we&apos;ll send you a link to set a new password.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#9C8B8F"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={({ pressed }) => [
            styles.button,
            (isSubmitting || pressed) && styles.buttonPressed,
            !email ? styles.buttonDisabled : null,
          ]}
          onPress={onSubmit}
          disabled={isSubmitting || !email}>
          {isSubmitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Send reset link</Text>
          )}
        </Pressable>

        <Link href="/(auth)/sign-in" style={styles.link}>
          <Text style={styles.linkText}>Back to sign in</Text>
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: Fonts.display,
    marginTop: 4,
  },
  subtitle: {
    opacity: 0.7,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1.5,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
  },
  button: {
    backgroundColor: Brand.primary,
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonPressed: {
    backgroundColor: Brand.primaryPressed,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Fonts.bodyBold,
    letterSpacing: 0.2,
  },
  error: {
    color: Brand.danger,
  },
  link: {
    marginTop: 4,
    alignSelf: 'center',
  },
  linkText: {
    color: Brand.primary,
    fontWeight: '500',
    fontFamily: Fonts.bodyBold,
  },
});
