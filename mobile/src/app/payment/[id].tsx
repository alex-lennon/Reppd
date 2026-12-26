import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';
import { PaymentStatus } from '@/components/payment/payment-status';
import { getRunnerPaymentBooking, type BookingRecord } from '@/lib/bookings';
import { canContinueBookingPayment } from '@/lib/booking-payment-eligibility';
import { payForBooking } from '@/lib/payment';
import { hasSupabaseConfig } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

export default function PaymentStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  if (authLoading) return <AppScreen><ActivityIndicator color={colors.accent} /></AppScreen>;
  if (!hasSupabaseConfig) return <AppScreen><Eyebrow>PAYMENT STATUS</Eyebrow><Notice title="Connect your account" body="Add the Supabase settings to this app to refresh your booking status." /></AppScreen>;
  if (!user) return <AppScreen><Eyebrow>PAYMENT STATUS</Eyebrow><Text style={styles.heading}>Sign in to check.</Text><Text style={styles.copy}>Your payment status is available after you sign in to the account that made the booking.</Text><Pressable onPress={() => router.push({pathname:'/login',params:{returnTab:'bookings'}})} style={styles.signIn}><Text style={styles.signInText}>LOG IN ↗</Text></Pressable></AppScreen>;
  return <SignedInPayment key={`${user.id}:${id}`} userId={user.id} id={id} />;
}

function SignedInPayment({ userId, id }: { userId: string; id: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const pollCount = useRef(0);
  const focused = useRef(false);
  const generation = useRef(0);
  const refreshing = useRef(false);
  const paying = useRef(false);

  const refresh = useCallback(async () => {
    if (!focused.current || refreshing.current || paying.current) return;
    refreshing.current = true;
    const request = generation.current;
    setLoading(true); setError('');
    try {
      const result = await getRunnerPaymentBooking(userId, id);
      if (request !== generation.current) return;
      if (result.error) throw result.error;
      setBooking(result.data);
      if (result.data?.payment_status === 'paid' || result.data?.payment_status === 'not_required') setAwaitingConfirmation(false);
      if (!result.data) setError('This booking was not found in your account.');
    } catch {
      if (request === generation.current) {
        setBooking(null);
        setError('Your payment status could not be refreshed. Check your connection and try again.');
      }
    } finally {
      if (request === generation.current) { refreshing.current = false; setLoading(false); }
    }
  }, [id, userId]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    generation.current += 1;
    refreshing.current = false;
    pollCount.current = 0;
    setBooking(null);
    void refresh();
    return () => { focused.current = false; generation.current += 1; refreshing.current = false; };
  }, [refresh]));

  useEffect(() => {
    if (!booking || (!canContinueBookingPayment(booking,userId) && !awaitingConfirmation) || pollCount.current >= 20) return;
    const timer = setInterval(() => {
      if (!focused.current || pollCount.current >= 20) { clearInterval(timer); return; }
      pollCount.current += 1;
      void refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [awaitingConfirmation, booking, refresh, userId]);

  async function retryPayment() {
    if (!focused.current || refreshing.current || paying.current || awaitingConfirmation || !booking || !canContinueBookingPayment(booking,userId)) return;
    const request = generation.current;
    paying.current = true;
    let shouldRefresh = false;
    setRetrying(true); setError('');
    try {
      // Recheck the exact current runner's booking before opening the native
      // payment sheet. A stale card must not initiate another payment.
      const current = await getRunnerPaymentBooking(userId,id);
      if (request !== generation.current) return;
      if (current.error) throw current.error;
      setBooking(current.data);
      if (!current.data || !canContinueBookingPayment(current.data,userId)) {
        if (!current.data) setError('This booking was not found in your account.');
        return;
      }
      const outcome = await payForBooking(id, userId);
      if (request !== generation.current) return;
      if (outcome.status === 'failed') setError(outcome.message);
      shouldRefresh = outcome.status !== 'failed';
      if (outcome.status === 'completed') {
        setAwaitingConfirmation(true);
        pollCount.current = 0;
      }
    } catch {
      if (request === generation.current) {
        setBooking(null);
        setError('Secure payment could not be opened. Check your connection and try again.');
      }
    } finally {
      paying.current = false;
      if (focused.current) {
        setRetrying(false);
        // After a focus change or completed/cancelled sheet, check the new
        // status; leave a failure visible until the user retries or refreshes.
        if (request !== generation.current || shouldRefresh) void refresh();
      }
    }
  }

  return <AppScreen>
    <View style={styles.top}><Pressable onPress={() => router.replace('/(tabs)/bookings')}><Text style={styles.back}>← BOOKINGS</Text></Pressable><Wordmark /></View>
    <PaymentStatus booking={booking} loading={loading} awaitingConfirmation={awaitingConfirmation} retrying={retrying} error={error} canPay={!!booking && canContinueBookingPayment(booking,userId)} onRefresh={() => void refresh()} onRetry={() => void retryPayment()} onBookings={() => router.replace('/(tabs)/bookings')} />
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
