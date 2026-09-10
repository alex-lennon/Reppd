import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Wordmark } from '@/components/Wordmark';
import { Colors, Radius, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';
import type { UserRole } from '@/types/database';

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const onSubmit = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const { needsEmailConfirmation } = await signUp({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role,
      });
      if (needsEmailConfirmation) {
        setConfirmationSent(true);
      }
      // Otherwise the session is set immediately and Stack.Protected
      // in the root layout navigates into (tabs) automatically.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign up failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmationSent) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Wordmark height={44} />
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.bodyText}>
            We sent a confirmation link to {email}. Confirm it, then sign in.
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
        <Text style={styles.title}>Create your account</Text>

        <View style={styles.roleRow}>
          <RoleOption label="I'm a buyer" selected={role === 'buyer'} onPress={() => setRole('buyer')} />
          <RoleOption
            label="I'm an athlete"
            selected={role === 'athlete'}
            onPress={() => setRole('athlete')}
          />
        </View>

        <View style={styles.form}>
          <TextField placeholder="Full name" autoComplete="name" value={fullName} onChangeText={setFullName} />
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
            autoComplete="password-new"
            value={password}
            onChangeText={setPassword}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Button
            label="Sign Up"
            onPress={onSubmit}
            loading={isSubmitting}
            disabled={!email || !password || !fullName}
            style={styles.submitButton}
          />
        </View>

        <Text style={styles.legalText}>
          By signing up, you agree to our{' '}
          <Link href="/legal/terms">
            <Text style={styles.legalLink}>Terms of Service</Text>
          </Link>{' '}
          and{' '}
          <Link href="/legal/privacy">
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </Link>
          .
        </Text>

        <Link href="/(auth)/sign-in" style={styles.link}>
          <Text style={styles.linkText}>Already have an account? Sign in</Text>
        </Link>
      </View>
    </SafeAreaView>
  );
}

function RoleOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.roleOption, selected && styles.roleOptionSelected]}
      onPress={onPress}>
      <Text style={selected ? styles.roleOptionTextSelected : styles.roleOptionText}>{label}</Text>
    </Pressable>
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
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  bodyText: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  roleRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignSelf: 'stretch',
  },
  roleOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  roleOptionSelected: {
    borderColor: Colors.gold,
    backgroundColor: 'rgba(212, 160, 44, 0.12)',
  },
  roleOptionText: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
  },
  roleOptionTextSelected: {
    fontFamily: Typography.bodyBold,
    color: Colors.gold,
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
  legalText: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  legalLink: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.gold,
  },
});
