import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Wordmark } from '@/components/Wordmark';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';

export default function SignInScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      await signIn(email.trim(), password);
      // Session change is picked up by AuthProvider; the root layout's
      // Stack.Protected guard handles navigating into (tabs).
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Wordmark height={56} />
        <Text style={styles.tagline}>Athletes. For athletes.</Text>

        <Text style={styles.title}>Log in</Text>
        <Text style={styles.subtitle}>Access your account and explore the marketplace.</Text>

        <View style={styles.form}>
          <TextField
            placeholder="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <TextField
            placeholder="Password"
            secureTextEntry
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Button
            label="Sign In"
            onPress={onSubmit}
            loading={isSubmitting}
            disabled={!email || !password}
            style={styles.submitButton}
          />

          <Link href="/(auth)/forgot-password" style={styles.link}>
            <Text style={styles.linkText}>Forgot password?</Text>
          </Link>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>DON&apos;T HAVE AN ACCOUNT? </Text>
          <Link href="/(auth)/sign-up">
            <Text style={styles.footerLink}>SIGN UP</Text>
          </Link>
        </View>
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
  },
  tagline: {
    ...Typography.eyebrow,
    color: Colors.gold,
    marginTop: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  title: {
    fontFamily: Typography.body,
    fontSize: Typography.size.h1,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxl,
  },
  form: {
    width: '100%',
    gap: Spacing.md,
  },
  submitButton: {
    marginTop: Spacing.sm,
  },
  link: {
    alignSelf: 'center',
    marginTop: Spacing.xs,
  },
  linkText: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.small,
    color: Colors.gold,
  },
  error: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.danger,
  },
  footer: {
    flexDirection: 'row',
    marginTop: Spacing.xxl,
  },
  footerText: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.eyebrow,
    letterSpacing: 1,
    color: Colors.textSecondary,
  },
  footerLink: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.eyebrow,
    letterSpacing: 1,
    color: Colors.gold,
    textDecorationLine: 'underline',
  },
});
