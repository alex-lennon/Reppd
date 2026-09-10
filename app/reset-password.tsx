import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Wordmark } from '@/components/Wordmark';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';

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
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Wordmark height={44} />
          <Text style={styles.title}>Password updated</Text>
          <Text style={styles.subtitle}>Your password has been changed. Sign in with your new password.</Text>
          <Button label="Continue to sign in" onPress={onContinue} style={styles.submitButton} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Wordmark height={44} />
        <Text style={styles.title}>Set a new password</Text>

        <View style={styles.form}>
          <TextField
            placeholder="New password"
            secureTextEntry
            autoComplete="password-new"
            value={password}
            onChangeText={setPassword}
          />
          <TextField
            placeholder="Confirm new password"
            secureTextEntry
            autoComplete="password-new"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Button
            label="Update password"
            onPress={onSubmit}
            loading={isSubmitting}
            disabled={!password || !confirmPassword}
            style={styles.submitButton}
          />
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
});
