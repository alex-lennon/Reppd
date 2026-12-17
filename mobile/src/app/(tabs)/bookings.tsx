import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen, ActionButton, Eyebrow, Notice, SectionTitle } from '@/components/common';
import { BookingCard } from '@/components/account/booking-card';
import { useAuth } from '@/providers/auth';
import { hasSupabaseConfig } from '@/lib/supabase';
import { getBookings, getCurrentMember, type BookingPerspective, type BookingRecord } from '@/lib/bookings';
import type { Member } from '@/lib/types';
import { colors, spacing } from '@/theme';

export default function BookingsScreen() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  if (authLoading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Eyebrow>YOUR REPPD</Eyebrow><Text style={styles.heading}>Bookings live here.</Text><Notice title="Connect your account" body="Add the Supabase settings to this app to sign in and view bookings." /></AppScreen>;
  if (!user) return <AppScreen><Eyebrow>YOUR REPPD</Eyebrow><Text style={styles.heading}>Your next conversation starts here.</Text><Text style={styles.copy}>Sign in to see upcoming sessions, payment status and call links.</Text><ActionButton title="Log in" onPress={() => router.push({ pathname: '/login', params: { returnTab: 'bookings' } })} /><ActionButton title="Create an account" secondary onPress={() => router.push('/signup')} /></AppScreen>;

  return <SignedInBookings key={user.id} userId={user.id} />;
}

function SignedInBookings({ userId }: { userId: string }) {
  const router = useRouter();
  const [member, setMember] = useState<Member | null>(null);
  const [choice, setPerspective] = useState<BookingPerspective>('runner');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; bookings?: BookingRecord[]; error?: string } | null>(null);
  const perspective = member?.role === 'athlete' ? choice : 'runner';
  const requestKey = `${choice}:${retry}`;

  useFocusEffect(useCallback(() => {
    let current = true;
    setResult(null);
    void (async () => {
      const memberResult = await getCurrentMember(userId);
      if (!current) return;
      if (memberResult.error || !memberResult.data) {
        setMember(null);
        setResult({ key: requestKey, error: 'Your account details are unavailable right now. Please try again.' });
        return;
      }
      setMember(memberResult.data);
      const actualPerspective = memberResult.data.role === 'athlete' ? choice : 'runner';
      const response = await getBookings(userId, actualPerspective);
      if (!current) return;
      if (response.error) throw response.error;
      setResult({ key: requestKey, bookings: response.data ?? [] });
    })().catch(() => {
      if (current) setResult({ key: requestKey, error: 'Your bookings could not be loaded. Check your connection and try again.' });
    });
    return () => { current = false; };
  }, [userId, choice, requestKey]));

  const settled = result?.key === requestKey ? result : null;
  const bookings = settled?.bookings ?? [];
  const reload = () => setRetry(value => value + 1);
  const switchPerspective = (next: BookingPerspective) => {
    if (choice !== next) { setPerspective(next); reload(); }
  };

  return <AppScreen>
    <Eyebrow>YOUR REPPD</Eyebrow>
    <Text style={styles.heading}>Bookings.</Text>
    <Text style={styles.copy}>See your sessions and what needs attention.</Text>
    {member?.role === 'athlete' && <View style={styles.switcher}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: perspective === 'runner' }} onPress={() => switchPerspective('runner')} style={[styles.switch, perspective === 'runner' && styles.selected]}><Text style={[styles.switchText, perspective === 'runner' && styles.selectedText]}>BOOKED BY YOU</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: perspective === 'athlete' }} onPress={() => switchPerspective('athlete')} style={[styles.switch, perspective === 'athlete' && styles.selected]}><Text style={[styles.switchText, perspective === 'athlete' && styles.selectedText]}>BOOKED WITH YOU</Text></Pressable>
    </View>}
    <SectionTitle title={perspective === 'athlete' ? 'Sessions you host' : 'Sessions you booked'} right={<Pressable accessibilityRole="button" onPress={reload}><Text style={styles.refresh}>REFRESH</Text></Pressable>} />
    {!settled ? <ActivityIndicator accessibilityLabel="Loading bookings" color={colors.accent} /> : settled.error ? <Notice title="Bookings unavailable" body={settled.error} action={<ActionButton title="Try again" secondary onPress={reload} />} /> : bookings.length === 0 ? <Notice title="Nothing booked yet" body={perspective === 'athlete' ? 'New bookings with you will appear here.' : 'Find an athlete and book a time that works for you.'} action={perspective === 'runner' ? <ActionButton title="Browse athletes" onPress={() => router.push('/')} /> : undefined} /> : <View style={styles.list}>{bookings.map((booking) => <BookingCard key={booking.id} booking={booking} perspective={perspective} onPayment={() => router.push(`/payment/${booking.id}`)} onManage={() => router.push(`/booking/${booking.id}`)} />)}</View>}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 42, lineHeight: 44, letterSpacing: -2, fontWeight: '900' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  refresh: { color: colors.accent, fontSize: 11, letterSpacing: 0.7, fontWeight: '900' },
  switcher: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.line },
  switch: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  selected: { borderBottomColor: colors.accent },
  switchText: { color: colors.muted, fontWeight: '800', fontSize: 11, letterSpacing: 0.4 },
  selectedText: { color: colors.ink },
  list: { gap: spacing.md },
});
