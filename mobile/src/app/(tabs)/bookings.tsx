import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen, ActionButton, Eyebrow, Notice, SectionTitle } from '@/components/common';
import { BookingCard } from '@/components/account/booking-card';
import { useAuth } from '@/providers/auth';
import { hasSupabaseConfig } from '@/lib/supabase';
import { getBookings, getCurrentMember, type BookingPerspective, type BookingRecord } from '@/lib/bookings';
import type { Member } from '@/lib/types';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';

export default function BookingsScreen() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [member, setMember] = useState<Member | null>(null);
  const [perspective, setPerspective] = useState<BookingPerspective>('runner');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user || !hasSupabaseConfig) { setLoading(false); return; }
    setLoading(true); setError('');
    const memberResult = await getCurrentMember(user.id);
    if (memberResult.error || !memberResult.data) {
      setMember(null); setBookings([]); setError('Your account details are unavailable right now. Please try again.'); setLoading(false); return;
    }
    setMember(memberResult.data);
    const currentPerspective = memberResult.data.role === 'athlete' ? perspective : 'runner';
    const result = await getBookings(user.id, currentPerspective);
    if (result.error) { setBookings([]); setError('Your bookings could not be loaded. Check your connection and try again.'); }
    else setBookings(result.data ?? []);
    setLoading(false);
  }, [user, perspective]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (authLoading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Eyebrow>YOUR REPPD</Eyebrow><Text style={styles.heading}>Bookings live here.</Text><Notice title="Connect your account" body="Add the Supabase settings to this app to sign in and view bookings." /></AppScreen>;
  if (!user) return <AppScreen><Eyebrow>YOUR REPPD</Eyebrow><Text style={styles.heading}>Your next conversation starts here.</Text><Text style={styles.copy}>Sign in to see upcoming sessions, payment status and call links.</Text><ActionButton title="Log in" onPress={() => router.push('/login')} /><ActionButton title="Create an account" secondary onPress={() => router.push('/signup')} /></AppScreen>;

  return <AppScreen>
    <Eyebrow>YOUR REPPD</Eyebrow>
    <Text style={styles.heading}>Bookings.</Text>
    <Text style={styles.copy}>See your sessions and what needs attention.</Text>
    {member?.role === 'athlete' && <View style={styles.switcher}>
      <Pressable onPress={() => setPerspective('runner')} style={[styles.switch, perspective === 'runner' && styles.selected]}><Text style={[styles.switchText, perspective === 'runner' && styles.selectedText]}>BOOKED BY YOU</Text></Pressable>
      <Pressable onPress={() => setPerspective('athlete')} style={[styles.switch, perspective === 'athlete' && styles.selected]}><Text style={[styles.switchText, perspective === 'athlete' && styles.selectedText]}>BOOKED WITH YOU</Text></Pressable>
    </View>}
    <SectionTitle title={perspective === 'athlete' ? 'Sessions you host' : 'Sessions you booked'} right={<Pressable onPress={() => void load()}><Text style={styles.refresh}>REFRESH</Text></Pressable>} />
    {loading ? <ActivityIndicator color={colors.accent} /> : error ? <Notice title="Bookings unavailable" body={error} action={<ActionButton title="Try again" secondary onPress={() => void load()} />} /> : bookings.length === 0 ? <Notice title="Nothing booked yet" body={perspective === 'athlete' ? 'New bookings with you will appear here.' : 'Find an athlete and book a time that works for you.'} action={perspective === 'runner' ? <ActionButton title="Browse athletes" onPress={() => router.push('/')} /> : undefined} /> : <View style={styles.list}>{bookings.map((booking) => <BookingCard key={booking.id} booking={booking} perspective={perspective} onPayment={() => router.push(`/payment/${booking.id}`)} onManage={() => void openReppdPath('/dashboard')} onVideo={() => void openReppdPath(`/video/${booking.id}`)} />)}</View>}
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
