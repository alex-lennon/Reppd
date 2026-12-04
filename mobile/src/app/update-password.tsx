import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function UpdatePasswordScreen() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!hasSupabaseConfig) { setError('Password update is unavailable until the app is connected to REPPD.'); return; }
    if (password.length < 12 || password.length > 128) { setError('Use a password between 12 and 128 characters.'); return; }
    if (password !== confirmation) { setError('Those passwords do not match.'); return; }
    setBusy(true); setError('');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) { setError('This reset link may have expired. Request a new one and try again.'); return; }
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) { setError('Your password was updated, but we could not sign you out. Close and reopen the app before logging in again.'); return; }
      setDone(true);
    } catch {
      setError('We could not connect. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><AppScreen>
    <Wordmark /><Eyebrow>ACCOUNT RECOVERY</Eyebrow><Text style={styles.heading}>Choose a new password.</Text>
    {done ? <>
      <Notice title="Password updated" body="Your new password is ready. Log in to continue." />
      <ActionButton title="Log in" onPress={() => router.replace('/login')} />
    </> : <>
      <Notice title="Keep your account secure" body="Use at least 12 characters. This reset link works once and may expire." />
      {error ? <Notice title="Could not update password" body={error} /> : null}
      <Field label="New password · 12 characters minimum" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={128} />
      <Field label="Confirm new password" value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void submit()} maxLength={128} />
      <ActionButton title="Update password" onPress={() => void submit()} disabled={!hasSupabaseConfig} busy={busy} />
      {busy && <ActivityIndicator color={colors.accent} />}
    </>}
  </AppScreen></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({ flex: { flex: 1 }, heading: { color: colors.ink, fontSize: 36, lineHeight: 39, fontWeight: '900', letterSpacing: -1.5 } });
