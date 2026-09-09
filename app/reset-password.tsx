import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput } from 'react-native';

import { Text, View } from '@/components/Themed';
import { Wordmark } from '@/components/Wordmark';
import { Brand } from '@/constants/Brand';
import { useAuth } from '@/contexts/AuthProvider';
import { Fonts } from '@/constants/Fonts';

// Reached by clicking the link in a password-reset email. Supabase's client
// detects the recovery token in the URL and sets a temporary session before
// this screen ever renders (see the PASSWORD_RECOVERY listener in
// app/_layout.tsx), so by the time someone is here they're authenticated
// only enough to set a new password -- not a normal signed-in session.
export default function ResetPasswordScreen() {
  const { updatePassword, signOut } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const onSubmit = async () => {
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update password');
    } finally {
      setIsSubmitting(false);
    }
  };

  const onContinue = async () => {
    // The recovery session shouldn't silently become a normal signed-in
    // session with a stale role/profile cache -- send them to sign in fresh.
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  if (done) {
    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Wordmark height={36} />
          <Text style={styles.title}>Password updated</Text>
          <Text style={styles.subtitle}>Your password has been changed. Sign in with your new password.</Text>
          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            onPress={onContinue}>
            <Text style={styles.buttonText}>Continue to sign in</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Wordmark height={36} />
        <Text style={styles.title}>Set a new password</Text>

        <TextInput
          style={styles.input}
          placeholder="New password"
          placeholderTextColor="#9C8B8F"
          secureTextEntry
          autoComplete="password-new"
          value={password}
          onChangeText={setPassword}
        />
        <TextInput
          style={styles.input}
          placeholder="Confirm new password"
          placeholderTextColor="#9C8B8F"
          secureTextEntry
          autoComplete="password-new"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={({ pressed }) => [
            styles.button,
            (isSubmitting || pressed) && styles.buttonPressed,
            !password || !confirmPassword ? styles.buttonDisabled : null,
          ]}
          onPress={onSubmit}
          disabled={isSubmitting || !password || !confirmPassword}>
          {isSubmitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Update password</Text>
          )}
        </Pressable>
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
});
