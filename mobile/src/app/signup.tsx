import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
import { authRedirectUrl } from '@/lib/auth-links';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';
import { isValidBirthDate } from '@/lib/age';

export default function SignupScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [emailSent, setEmailSent] = useState(false);

  const submit = async () => {
    if (!hasSupabaseConfig) { setError('Sign-up is unavailable until the app is connected to REPPD.'); return; }
    if (!name.trim() || !isValidBirthDate(birthDate) || !email.trim() || password.length < 12 || password.length > 128) {
      setError('Enter your name, a valid birth date (you must be at least 13), and email. Use a password between 12 and 128 characters.');
      return;
    }
    setBusy(true); setError('');
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim(), birth_date: birthDate },
          emailRedirectTo: authRedirectUrl('signup-confirmed'),
        },
      });
      if (signUpError) { setError('We could not create your account. Check your details or try again later.'); return; }
      if (data.session) router.replace('/(tabs)');
      else setEmailSent(true);
    } catch {
      setError('We could not connect. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><AppScreen>
    <Wordmark /><Eyebrow>JOIN REPPD</Eyebrow><Text style={styles.heading}>Make your next session count.</Text>
    <Text style={styles.copy}>Create a runner account in the app. Athlete accounts remain invitation-only.</Text>
    {!hasSupabaseConfig && <Notice title="Sign-up is not connected" body="Add the Supabase app settings to enable account access." />}
    {emailSent ? <Notice title="Check your email" body="If you can create an account with these details, REPPD has sent a confirmation link. Open the latest email on this phone to confirm and return to the app." /> : <>
      {error ? <Notice title="Could not create account" body={error} /> : null}
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" returnKeyType="next" maxLength={100} />
      <Field label="Date of birth · YYYY-MM-DD" value={birthDate} onChangeText={setBirthDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" returnKeyType="next" maxLength={10} />
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="next" maxLength={254} />
      <Field label="Password · 12 characters minimum" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={() => void submit()} maxLength={128} />
      <Text style={styles.fine}>By creating an account, you agree to REPPD’s booking terms and acknowledge the privacy notice.</Text>
      <Pressable accessibilityRole="link" onPress={() => void openReppdPath('/terms')}><Text style={styles.link}>Read booking terms ↗</Text></Pressable>
      <Pressable accessibilityRole="link" onPress={() => void openReppdPath('/privacy')}><Text style={styles.link}>Read privacy notice ↗</Text></Pressable>
      <ActionButton title="Create account" onPress={() => void submit()} disabled={!hasSupabaseConfig || !isValidBirthDate(birthDate)} busy={busy} />
      <ActionButton title="Continue signup on website ↗" secondary onPress={() => void openReppdPath('/signup')} />
      {busy && <ActivityIndicator color={colors.red} />}
    </>}
    <Link href="/login" asChild><Pressable accessibilityRole="link"><Text style={styles.link}>Already have an account? Log in ↗</Text></Pressable></Link>
    {emailSent && <ActionButton title="Back to discover" secondary onPress={() => router.replace('/(tabs)')} />}
  </AppScreen></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({ flex: { flex: 1 }, heading: { color: colors.ink, fontSize: 38, lineHeight: 40, fontWeight: '900', letterSpacing: -1.5 }, copy: { color: colors.muted, fontSize: 15, lineHeight: 22 }, fine: { color: colors.muted, fontSize: 12, lineHeight: 18 }, link: { color: colors.ink, fontSize: 13, fontWeight: '800', paddingVertical: spacing.xs } });
