import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { authReturnTab } from '@/lib/auth-return';
import { colors, spacing } from '@/theme';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTab?: string | string[] }>();
  const returnTab = authReturnTab(params.returnTab);
  const destination = returnTab ? `/(tabs)/${returnTab}` as const : undefined;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!hasSupabaseConfig) { setError('Sign-in is unavailable until the app is connected to REPPD.'); return; }
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true); setError('');
    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) { setError('Unable to log in. Check your details and confirm your email address.'); return; }
      if (authData.user) {
        const { data: member } = await supabase.from('members').select('full_name,date_of_birth').eq('id', authData.user.id).maybeSingle();
        if (!member?.full_name?.trim() || !member.date_of_birth) {
          router.replace(destination ? { pathname: '/complete-profile', params: { next: destination } } : '/complete-profile');
          return;
        }
      }
      if (destination) router.replace(destination);
      else if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/account');
    } catch {
      setError('We could not connect. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><AppScreen>
    <Wordmark /><Eyebrow>WELCOME BACK</Eyebrow><Text style={styles.heading}>Log in.</Text><Text style={styles.copy}>Pick up where you left off.</Text>
    {!hasSupabaseConfig && <Notice title="Sign-in is not connected" body="Add the Supabase app settings to enable account access." />}
    {error ? <Notice title="Could not log in" body={error} /> : null}
    <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
    <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={() => void submit()} />
    <ActionButton title="Log in" onPress={() => void submit()} disabled={!hasSupabaseConfig} busy={busy} />
    <Pressable accessibilityRole="link" onPress={() => router.push(returnTab ? { pathname: '/forgot-password', params: { returnTab } } : '/forgot-password')}><Text style={styles.link}>Forgot your password? Reset it here ↗</Text></Pressable>
    <Link href={returnTab ? { pathname: '/signup', params: { returnTab } } : '/signup'} asChild><Pressable accessibilityRole="link"><Text style={styles.link}>New to REPPD? Create an account ↗</Text></Pressable></Link>
  </AppScreen></KeyboardAvoidingView>;
}

const styles = StyleSheet.create({ flex: { flex: 1 }, heading: { color: colors.ink, fontSize: 42, lineHeight: 44, fontWeight: '900', letterSpacing: -2 }, copy: { color: colors.muted, fontSize: 15 }, link: { color: colors.ink, fontSize: 13, fontWeight: '800', paddingVertical: spacing.sm }, });
