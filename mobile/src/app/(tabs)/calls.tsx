import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice, Wordmark } from '@/components/common';
import { BookingCard } from '@/components/account/booking-card';
import { useAuth } from '@/providers/auth';
import { hasSupabaseConfig } from '@/lib/supabase';
import { getBookings, getCurrentMember, type BookingPerspective, type BookingRecord } from '@/lib/bookings';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';

export default function CallsScreen() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [calls, setCalls] = useState<BookingRecord[]>([]);
  const [perspective, setPerspective] = useState<BookingPerspective>('runner');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user || !hasSupabaseConfig) { setCalls([]); setLoading(false); return; }
    setLoading(true); setError('');
    const member = await getCurrentMember(user.id);
    if (member.error || !member.data) { setError('Your account details could not be loaded.'); setLoading(false); return; }
    const currentPerspective = member.data.role === 'athlete' ? 'athlete' : 'runner';
    setPerspective(currentPerspective);
    const result = await getBookings(user.id, currentPerspective);
    if (result.error) { setError('Your calls could not be loaded. Check your connection and try again.'); setCalls([]); }
    else setCalls((result.data || []).filter((booking) => booking.status === 'confirmed' && new Date(booking.ends_at) > new Date()));
    setLoading(false);
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (authLoading) return <AppScreen><ActivityIndicator color={colors.lime} /></AppScreen>;
  if (!user) return <AppScreen><Wordmark /><Text style={styles.heading}>Calls.</Text><Text style={styles.copy}>Sign in to see your upcoming video sessions.</Text><ActionButton title="LOG IN" onPress={() => router.push('/login')} /><ActionButton title="CREATE AN ACCOUNT" secondary onPress={() => router.push('/signup')} /></AppScreen>;

  return <AppScreen>
    <Wordmark />
    <View style={styles.titleRow}><Text style={styles.heading}>Calls.</Text><Pressable onPress={() => void load()}><Text style={styles.refresh}>REFRESH</Text></Pressable></View>
    <Text style={styles.copy}>Your upcoming video sessions.</Text>
    {loading ? <ActivityIndicator color={colors.lime} /> : error ? <Notice title="Calls unavailable" body={error} action={<ActionButton title="TRY AGAIN" secondary onPress={() => void load()} />} /> : calls.length ? <View style={styles.list}>{calls.map((booking) => <BookingCard key={booking.id} booking={booking} perspective={perspective} onPayment={() => router.push(`/payment/${booking.id}`)} onManage={() => void openReppdPath('/bookings')} onVideo={() => void openReppdPath(`/video/${booking.id}`)} />)}</View> : <Notice title="No upcoming calls" body="Your confirmed video sessions will appear here." action={<ActionButton title="BROWSE ATHLETES" onPress={() => router.push('/')} />} />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 36, lineHeight: 40, fontWeight: '900', letterSpacing: -1.4 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  copy: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  refresh: { color: colors.lime, fontSize: 11, fontWeight: '900', letterSpacing: 0.6 },
  list: { gap: spacing.md },
});
