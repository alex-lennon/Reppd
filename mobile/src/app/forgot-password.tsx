import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { Link, useLocalSearchParams } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
import { authReturnTab } from '@/lib/auth-return';
import { authRedirectUrl } from '@/lib/auth-links';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme';
import { openReppdPath } from '@/lib/web';

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ returnTab?: string | string[] }>();
  const returnTab = authReturnTab(params.returnTab);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  const submit = async () => {
    if (!hasSupabaseConfig) { setError('Password recovery is unavailable until the app is connected to REPPD.'); return; }
    if (!email.trim()) { setError('Enter the email address for your account.'); return; }
    setBusy(true); setError('');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectUrl('update-password'),
      });
      if (resetError) { setError('We could not send a reset link. Wait a few minutes, then try again.'); return; }
      setEmailSent(true);
    } catch {
      setError('We could not connect. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><AppScreen>
    <Wordmark /><Eyebrow>ACCOUNT RECOVERY</Eyebrow><Text style={styles.heading}>Reset your password.</Text>
    <Text style={styles.copy}>We’ll send a secure link to the email address on your REPPD account.</Text>
    {!hasSupabaseConfig && <Notice title="Recovery is not connected" body="Add the Supabase app settings to enable password recovery." />}
    {emailSent ? <Notice title="Check your email" body="If an account exists for that address, we’ve sent a reset link. Open the latest email on this phone to choose a new password." /> : <>
      {error ? <Notice title="Could not send reset link" body={error} /> : null}
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" onSubmitEditing={() => void submit()} />
      <ActionButton title="Send reset link" onPress={() => void submit()} disabled={!hasSupabaseConfig} busy={busy} />
      <ActionButton title="Reset password on website ↗" secondary onPress={() => void openReppdPath('/forgot-password')} />
      {busy && <ActivityIndicator color={colors.accent} />}
    </>}
    <Link dismissTo href={returnTab ? { pathname: '/login', params: { returnTab } } : '/login'} asChild><Pressable accessibilityRole="link"><Text style={styles.link}>Back to log in ↗</Text></Pressable></Link>
  </AppScreen></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({ flex: { flex: 1 }, heading: { color: colors.ink, fontSize: 37, lineHeight: 40, fontWeight: '900', letterSpacing: -1.5 }, copy: { color: colors.muted, fontSize: 15, lineHeight: 22 }, link: { color: colors.ink, fontSize: 13, fontWeight: '800', paddingVertical: spacing.sm } });
