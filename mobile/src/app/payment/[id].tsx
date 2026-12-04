import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { PaymentStatus } from '@/components/payment/payment-status';
import { getBookings, type BookingRecord } from '@/lib/bookings';
import { payForBooking } from '@/lib/payment';
import { hasSupabaseConfig } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

export default function PaymentStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const pollCount = useRef(0);
  const refreshing = useRef(false);

  const refresh = useCallback(async () => {
    if (!user || !hasSupabaseConfig) { setLoading(false); return; }
    if (refreshing.current) return;
    refreshing.current = true;
    setLoading(true); setError('');
    try {
      const result = await getBookings(user.id, 'runner');
      if (result.error) {
        setError('Your payment status could not be refreshed. Check your connection and try again.');
      } else {
        const current = (result.data || []).find((item) => item.id === id) || null;
        setBooking(current);
        if (current?.payment_status === 'paid') setAwaitingConfirmation(false);
        if (!current) setError('This booking was not found in your account.');
      }
    } catch {
      setError('Your payment status could not be refreshed. Check your connection and try again.');
    } finally {
      refreshing.current = false;
      setLoading(false);
    }
  }, [id, user]);

  useFocusEffect(useCallback(() => {
    pollCount.current = 0;
    void refresh();
  }, [refresh]));

  useEffect(() => {
    if (!booking || (booking.payment_status !== 'unpaid' && !awaitingConfirmation) || pollCount.current >= 20) return;
    const timer = setInterval(() => {
      if (pollCount.current >= 20) { clearInterval(timer); return; }
      pollCount.current += 1;
      void refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [awaitingConfirmation, booking?.payment_status, refresh]);

  async function retryPayment() {
    setRetrying(true); setError('');
    try {
      const outcome = await payForBooking(id);
      if (outcome.status === 'failed') setError(outcome.message);
      if (outcome.status === 'completed') {
        setAwaitingConfirmation(true);
        pollCount.current = 0;
        await refresh();
      }
    } catch {
      setError('Secure payment could not be opened. Check your connection and try again.');
    } finally { setRetrying(false); }
  }

  if (authLoading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Eyebrow>PAYMENT STATUS</Eyebrow><Notice title="Connect your account" body="Add the Supabase settings to this app to refresh your booking status." /></AppScreen>;
  if (!user) return <AppScreen><Eyebrow>PAYMENT STATUS</Eyebrow><Text style={styles.heading}>Sign in to check.</Text><Text style={styles.copy}>Your payment status is available after you sign in to the account that made the booking.</Text><Pressable onPress={() => router.push(`/login?next=${encodeURIComponent(`/payment/${id}`)}`)} style={styles.signIn}><Text style={styles.signInText}>LOG IN ↗</Text></Pressable></AppScreen>;

  return <AppScreen>
    <View style={styles.top}><Pressable onPress={() => router.replace('/(tabs)/bookings')}><Text style={styles.back}>← BOOKINGS</Text></Pressable><Wordmark /></View>
    {loading && !booking ? <PaymentStatus booking={null} loading onRefresh={() => void refresh()} onRetry={() => void retryPayment()} onBookings={() => router.replace('/(tabs)/bookings')} /> : <PaymentStatus booking={booking} loading={loading} awaitingConfirmation={awaitingConfirmation} retrying={retrying} error={error} onRefresh={() => void refresh()} onRetry={() => void retryPayment()} onBookings={() => router.replace('/(tabs)/bookings')} />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { color: colors.ink, fontSize: 10, letterSpacing: 0.8, fontWeight: '900' },
  heading: { color: colors.ink, fontSize: 36, lineHeight: 38, fontWeight: '900' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  signIn: { minHeight: 52, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg },
  signInText: { color: colors.paper, fontWeight: '900', fontSize: 13, letterSpacing: 0.6 },
});
