import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { useAuth } from '@/providers/auth';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/bookings';
import type { Member } from '@/lib/types';
import { openReppdPath } from '@/lib/web';
import { colors } from '@/theme';

export default function AccountScreen() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user || !hasSupabaseConfig) { setMember(null); return; }
    setLoading(true); setError('');
    void getCurrentMember(user.id).then(({ data, error: queryError }) => {
      if (!active) return;
      setMember(data ?? null);
      if (queryError || !data) setError('Your account details could not be loaded.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [user]);

  const signOut = async () => {
    setSigningOut(true); setError('');
    const { error: signOutError } = await supabase.auth.signOut();
    setSigningOut(false);
    if (signOutError) setError('You could not be signed out. Please try again.');
  };

  if (authLoading || loading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Notice title="Set up your account connection" body="Add the Supabase settings to this app to sign in." /></AppScreen>;
  if (!user) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Text style={styles.heading}>Your REPPD, in one place.</Text><Text style={styles.copy}>Sign in to keep track of your sessions and account.</Text><ActionButton title="Log in" onPress={() => router.push('/login')} /><ActionButton title="Create an account" secondary onPress={() => router.push('/signup')} /></AppScreen>;

  return <AppScreen>
    <Wordmark />
    <Eyebrow>ACCOUNT</Eyebrow>
    <Text style={styles.heading}>{member?.full_name || 'Your account'}</Text>
    <Text style={styles.email}>{user.email || 'Signed in'}</Text>
    {error ? <Notice title="Account issue" body={error} /> : <Notice title={member?.role === 'athlete' ? 'Athlete account' : 'Runner account'} body={member?.role === 'athlete' ? 'Your athlete tools, availability and payout settings are managed securely on REPPD web.' : 'Manage your personal details and privacy choices on REPPD web.'} />}
    <ActionButton title="Manage account on web ↗" onPress={() => void openReppdPath('/dashboard')} />
    <ActionButton title="Reset password" secondary onPress={() => router.push('/forgot-password')} />
    <ActionButton title="Log out" secondary busy={signingOut} onPress={() => void signOut()} />
    <ActionButton title="Privacy policy" secondary onPress={() => {
      void openReppdPath('/privacy').catch(() => setError('The privacy policy could not be opened.'));
    }} />
    <ActionButton title="Delete account" secondary onPress={() => router.push('/delete-account')} />
    <Text style={styles.fine}>Profile changes and athlete payout settings are managed on REPPD web.</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 36, lineHeight: 39, letterSpacing: -1.5, fontWeight: '900' },
  email: { color: colors.muted, fontSize: 15 },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  fine: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
