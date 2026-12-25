import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { useAuth } from '@/providers/auth';
import { hasSupabaseConfig, supabase } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/bookings';
import type { Member } from '@/lib/types';
import { openReppdPath } from '@/lib/web';
import { nativeOwnerCommission } from '@/lib/owner-commission';
import { OwnerCommission } from '@/components/owner-commission';
import { colors, spacing } from '@/theme';

const helpLinks = [
  ['Get help', '/support'],
  ['Safety', '/safety'],
  ['Privacy policy', '/privacy'],
  ['Terms of service', '/terms'],
] as const;

function HelpAndLegal() {
  const [error, setError] = useState('');
  return <View style={styles.help}>
    <Text accessibilityRole="header" style={styles.helpHeading}>Help and legal</Text>
    {helpLinks.map(([label, path]) => <Pressable
      key={path}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint="Opens on the Reppd website"
      style={({ pressed }) => [styles.helpLink, pressed && styles.helpLinkPressed]}
      onPress={() => {
        setError('');
        void openReppdPath(path).catch(() => setError('Could not open this page. Please try again.'));
      }}
    >
      <Text style={styles.linkLabel}>{label}</Text>
      <Text aria-hidden style={styles.linkLabel}>↗</Text>
    </Pressable>)}
    {error ? <Text accessibilityRole="alert" style={styles.helpError}>{error}</Text> : null}
  </View>;
}

export default function AccountScreen() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  if (authLoading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Notice title="Set up your account connection" body="Add the Supabase settings to this app to sign in." /><HelpAndLegal /></AppScreen>;
  if (!user) return <AppScreen><Wordmark /><Eyebrow>ACCOUNT</Eyebrow><Text style={styles.heading}>Your REPPD, in one place.</Text><Text style={styles.copy}>Sign in to keep track of your sessions and account.</Text><ActionButton title="Log in" onPress={() => router.push('/login')} /><ActionButton title="Create an account" secondary onPress={() => router.push('/signup')} /><HelpAndLegal /></AppScreen>;

  return <SignedInAccount key={user.id} userId={user.id} email={user.email} />;
}

function SignedInAccount({ userId, email }: { userId: string; email?: string }) {
  const router = useRouter();
  const [result, setResult] = useState<{ member: Member | null; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [webError, setWebError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    setResult(null);
    void (async () => {
      try {
        const { data, error } = await getCurrentMember(userId);
        if (!active) return;
        if (error || !data || data.id !== userId || (data.role !== 'runner' && data.role !== 'athlete')) {
          setResult({ member: null, error: 'Your account details could not be loaded. Try again.' });
        } else {
          setResult({ member: data });
        }
      } catch {
        if (active) setResult({ member: null, error: 'Your account details could not be loaded. Try again.' });
      }
    })();
    return () => { active = false; };
  }, [userId, retry]));

  const member = result?.member;
  const reload = () => {
    setResult(null);
    setRetry(value => value + 1);
  };

  const openAccountPage = (path: '/account' | '/settings' | '/dashboard/athlete') => {
    setWebError('');
    void openReppdPath(path).catch(() => setWebError('Could not open the Reppd website. Please try again.'));
  };

  const signOut = async () => {
    setSigningOut(true); setSignOutError('');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch {
      setSignOutError('You could not be signed out. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };


  return <AppScreen>
    <Wordmark />
    <Eyebrow>ACCOUNT</Eyebrow>
    <Text style={styles.heading}>{member?.full_name || 'Your account'}</Text>
    <Text style={styles.email}>{email || 'Signed in'}</Text>
    {!result ? <ActivityIndicator accessibilityLabel="Loading account details" color={colors.accent} /> : result.error ? <Notice title="Account issue" body={result.error} action={<ActionButton title="Try again" secondary onPress={reload} />} /> : <Notice title={member?.role === 'athlete' ? 'Athlete account' : 'Runner account'} body={member?.role === 'athlete' ? 'Your athlete tools, availability and payout settings are managed securely on REPPD web.' : 'Manage your personal details and privacy choices on REPPD web.'} action={<ActionButton title="Refresh account" secondary onPress={reload} />} />}
    {nativeOwnerCommission && member && !signingOut && <OwnerCommission key={userId} userId={userId} refreshKey={retry} onOpenWebsite={() => openAccountPage('/account')} />}
    <ActionButton title="Settings on website" onPress={() => openAccountPage('/settings')} />
    {member?.role === 'athlete' && <ActionButton title="Athlete workspace on website" secondary onPress={() => openAccountPage('/dashboard/athlete')} />}
    <ActionButton title="Account on website" secondary onPress={() => openAccountPage('/account')} />
    {webError ? <Text accessibilityRole="alert" style={styles.helpError}>{webError}</Text> : null}
    <ActionButton title="Reset password" secondary onPress={() => router.push('/forgot-password')} />
    <ActionButton title="Log out" secondary busy={signingOut} onPress={() => void signOut()} />
    {signOutError ? <Text accessibilityRole="alert" style={styles.helpError}>{signOutError}</Text> : null}
    <ActionButton title="Delete account" secondary onPress={() => router.push('/delete-account')} />
    <HelpAndLegal />
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 36, lineHeight: 39, letterSpacing: -1.5, fontWeight: '900' },
  email: { color: colors.muted, fontSize: 15 },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  help: { gap: spacing.xs },
  helpHeading: { color: colors.ink, fontSize: 20, fontWeight: '800', marginBottom: spacing.xs },
  helpLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: spacing.sm },
  helpLinkPressed: { opacity: 0.7 },
  linkLabel: { color: colors.ink, fontSize: 15, flexShrink: 1 },
  helpError: { color: colors.danger, fontSize: 14, marginTop: spacing.sm },
});
