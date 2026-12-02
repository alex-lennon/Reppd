import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { Field } from '@/components/account/field';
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
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fullName, setFullName] = useState('');

  useEffect(() => {
    let active = true;
    if (!user || !hasSupabaseConfig) { setMember(null); return; }
    setLoading(true); setError('');
    void getCurrentMember(user.id).then(({ data, error: queryError }) => {
      if (!active) return;
      setMember(data ?? null);
      setFullName(data?.full_name ?? '');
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

  const saveProfile = async () => {
    const name = fullName.trim();
    if (!name || name.length > 100) { setError('Enter your name using 1 to 100 characters.'); return; }
    setSaving(true); setError(''); setSaved(false);
    const { data, error: updateError } = await supabase.from('members').update({ full_name: name }).eq('id', user?.id).select('id').maybeSingle();
    setSaving(false);
    if (updateError || !data) { setError('Your name could not be saved. Please try again.'); return; }
    setMember((current) => current ? { ...current, full_name: name } : current);
    setSaved(true);
  };

  if (authLoading || loading) return <AppScreen><ActivityIndicator color={colors.red} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Notice title="Set up your account connection" body="Add the Supabase settings to this app to sign in." /></AppScreen>;
  if (!user) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Text style={styles.heading}>Your REPPD, in one place.</Text><Text style={styles.copy}>Sign in to keep track of your sessions and account.</Text><ActionButton title="Log in" onPress={() => router.push('/login')} /><ActionButton title="Create an account" secondary onPress={() => router.push('/signup')} /></AppScreen>;

  return <AppScreen>
    <Wordmark />
    <Eyebrow>ACCOUNT</Eyebrow>
    <Text style={styles.heading}>{member?.full_name || 'Your account'}</Text>
    <Text style={styles.email}>{user.email || 'Signed in'}</Text>
    <Field label="Name" value={fullName} onChangeText={(value) => { setFullName(value); setSaved(false); }} maxLength={100} autoCapitalize="words" autoComplete="name" textContentType="name" />
    <ActionButton title="SAVE NAME" busy={saving} onPress={() => void saveProfile()} />
    {error ? <Notice title="Account issue" body={error} /> : saved ? <Notice title="Changes saved" body="Your account name has been updated." /> : null}
    <Notice title={member?.role === 'athlete' ? 'Athlete account' : 'Runner account'} body={member?.role === 'athlete' ? 'Manage athlete sessions, availability, coaching plans and payouts from your workspace.' : 'Your bookings and payment status are available in the Bookings tab.'} />
    <ActionButton title={member?.role === 'athlete' ? 'OPEN ATHLETE WORKSPACE ↗' : 'MANAGE ACCOUNT ↗'} onPress={() => void openReppdPath(member?.role === 'athlete' ? '/dashboard/athlete' : '/account')} />
    {member?.role === 'athlete' && <ActionButton title="ATHLETE SETUP ↗" secondary onPress={() => void openReppdPath('/settings')} />}
    <ActionButton title="PRIVACY NOTICE ↗" secondary onPress={() => void openReppdPath('/privacy')} />
    <ActionButton title="TERMS & BOOKING POLICY ↗" secondary onPress={() => void openReppdPath('/terms')} />
    <ActionButton title="SAFETY INFORMATION ↗" secondary onPress={() => void openReppdPath('/safety')} />
    <ActionButton title="ACCOUNT SECURITY & DELETION ↗" secondary onPress={() => void openReppdPath('/settings')} />
    <ActionButton title="Reset password" secondary onPress={() => router.push('/forgot-password')} />
    <ActionButton title="Log out" secondary busy={signingOut} onPress={() => void signOut()} />
    <Text style={styles.fine}>Payments, refunds, athlete payouts, profile changes and account deletion are handled on REPPD web.</Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 36, lineHeight: 39, letterSpacing: -1.5, fontWeight: '900' },
  email: { color: colors.muted, fontSize: 15 },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  fine: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
