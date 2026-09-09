import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Wordmark } from '@/components/Wordmark';
import { Brand } from '@/constants/Brand';
import { useAuth } from '@/contexts/AuthProvider';
import type { UserRole } from '@/types/database';
import { Fonts } from '@/constants/Fonts';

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
      <View style={styles.container}>
        <View style={styles.card}>
          <Wordmark />
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.bodyText}>
            We sent a confirmation link to {email}. Confirm it, then sign in.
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
        <Wordmark />
        <Text style={styles.title}>Create your account</Text>

        <View style={styles.roleRow}>
          <RoleOption label="I'm a buyer" selected={role === 'buyer'} onPress={() => setRole('buyer')} />
          <RoleOption
            label="I'm an athlete"
            selected={role === 'athlete'}
            onPress={() => setRole('athlete')}
          />
        </View>

        <TextInput
          style={styles.input}
          placeholder="Full name"
          placeholderTextColor="#9C8B8F"
          autoComplete="name"
          value={fullName}
          onChangeText={setFullName}
        />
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
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor="#9C8B8F"
          secureTextEntry
          autoComplete="password-new"
          value={password}
          onChangeText={setPassword}
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={({ pressed }) => [
            styles.button,
            (isSubmitting || pressed) && styles.buttonPressed,
            !email || !password || !fullName ? styles.buttonDisabled : null,
          ]}
          onPress={onSubmit}
          disabled={isSubmitting || !email || !password || !fullName}>
          {isSubmitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign Up</Text>
          )}
        </Pressable>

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
    </View>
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
    fontSize: 22,
    fontWeight: '700',
    fontFamily: Fonts.display,
    marginTop: -4,
    marginBottom: 4,
  },
  bodyText: {
    opacity: 0.8,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  roleOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  roleOptionSelected: {
    borderColor: Brand.primary,
    backgroundColor: Brand.primaryMuted,
  },
  roleOptionText: {
    opacity: 0.8,
  },
  roleOptionTextSelected: {
    color: Brand.primary,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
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
  legalText: {
    marginTop: 4,
    fontSize: 13,
    opacity: 0.7,
    textAlign: 'center',
  },
  legalLink: {
    fontSize: 13,
    color: Brand.primary,
  },
});
