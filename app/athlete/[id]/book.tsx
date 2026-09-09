import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { useAuth } from '@/contexts/AuthProvider';
import { getFunctionErrorMessage } from '@/lib/functionsError';
import { pollBookingConfirmed } from '@/lib/pollBookingConfirmed';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, MinorSafeguardingMeasure } from '@/types/database';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

const SLOT_HOURS = [9, 13, 17];
const SLOT_DAYS_AHEAD = 7;

function generateSlots() {
  const slots: { date: Date; label: string }[] = [];
  const now = new Date();
  for (let d = 1; d <= SLOT_DAYS_AHEAD; d++) {
    for (const hour of SLOT_HOURS) {
      const date = new Date(now);
      date.setDate(date.getDate() + d);
      date.setHours(hour, 0, 0, 0);
      slots.push({
        date,
        label: date.toLocaleString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    }
  }
  return slots;
}

type PaymentPhase = 'idle' | 'redirecting' | 'awaiting_confirmation' | 'confirmed' | 'cancelled';

export default function BookAthleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();

  const [athlete, setAthlete] = useState<AthleteDirectoryEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<Date | null>(null);
  const [safeguardingMeasure, setSafeguardingMeasure] = useState<MinorSafeguardingMeasure | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>('idle');

  const slots = useMemo(generateSlots, []);

  useEffect(() => {
    supabase
      .from('athlete_directory')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError(fetchError.message);
        } else {
          setAthlete(data);
        }
        setIsLoading(false);
      });
  }, [id]);

  const goToCheckout = async (id: string) => {
    setError(null);
    setPaymentPhase('redirecting');

    const redirectUrl = Linking.createURL('/athlete/checkout-return');
    const successUrl = `${redirectUrl}?outcome=success&bookingId=${id}`;
    const cancelUrl = `${redirectUrl}?outcome=cancel&bookingId=${id}`;

    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        'stripe-checkout-session',
        { body: { bookingId: id, successUrl, cancelUrl } }
      );
      if (invokeError) throw invokeError;
      if (!data.url) throw new Error('No checkout URL returned.');

      if (Platform.OS === 'web') {
        // A popup opened this long after the click is no longer tied to the
        // user gesture, so Chrome silently blocks it and the app hangs
        // forever. A full-page redirect is the standard, reliable approach
        // for web checkout; checkout-return.tsx picks up from there.
        window.location.href = data.url;
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);

      if (result.type === 'success' && result.url.includes('outcome=success')) {
        setPaymentPhase('awaiting_confirmation');
        const confirmed = await pollBookingConfirmed(id);
        setPaymentPhase(confirmed ? 'confirmed' : 'awaiting_confirmation');
        // If not yet confirmed, the webhook may just be slow; the booking
        // will update once it lands and the user checks Bookings.
      } else {
        setPaymentPhase('cancelled');
      }
    } catch (e) {
      setError(await getFunctionErrorMessage(e, 'Could not start checkout.'));
      setPaymentPhase('cancelled');
    }
  };

  const onConfirm = async () => {
    if (!athlete || !session) return;
    if (!selectedSlot) {
      setError('Choose a time slot.');
      return;
    }
    if (athlete.is_minor && !safeguardingMeasure) {
      setError('Select a safeguarding option for this junior athlete.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const scheduledEnd = new Date(selectedSlot.getTime() + 60 * 60 * 1000);
    const { data: booking, error: insertError } = await supabase
      .from('bookings')
      .insert({
        athlete_id: athlete.id,
        buyer_id: session.user.id,
        scheduled_start: selectedSlot.toISOString(),
        scheduled_end: scheduledEnd.toISOString(),
        price_paid_gbp: athlete.hourly_rate_gbp,
        minor_safeguarding_measure: athlete.is_minor ? safeguardingMeasure : null,
      })
      .select('id')
      .single();

    setIsSubmitting(false);

    if (insertError || !booking) {
      if (insertError?.code === '23505') {
        setError('That time slot was just booked by someone else. Pick another.');
      } else {
        setError(insertError?.message ?? 'Failed to create booking.');
      }
      return;
    }

    setBookingId(booking.id);
    await goToCheckout(booking.id);
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!athlete) {
    return (
      <View style={styles.centered}>
        <Text>{error ?? 'Athlete not found.'}</Text>
      </View>
    );
  }

  if (!athlete.stripe_onboarding_complete) {
    return (
      <View style={styles.centered}>
        <Text>{athlete.full_name} isn&apos;t accepting bookings yet.</Text>
      </View>
    );
  }

  if (paymentPhase === 'confirmed') {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Booking confirmed</Text>
        <Text style={styles.successText}>Your call with {athlete.full_name} is booked and paid.</Text>
        <Pressable style={styles.confirmButton} onPress={() => router.replace('/')}>
          <Text style={styles.confirmButtonText}>Back to Browse</Text>
        </Pressable>
      </View>
    );
  }

  if (paymentPhase === 'awaiting_confirmation') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
        <Text style={styles.successText}>
          Payment received — confirming your booking. This can take a few seconds.
        </Text>
        <Pressable style={styles.confirmButton} onPress={() => router.replace('/')}>
          <Text style={styles.confirmButtonText}>Back to Browse</Text>
        </Pressable>
      </View>
    );
  }

  if (paymentPhase === 'redirecting') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
        <Text>Opening secure payment…</Text>
      </View>
    );
  }

  if (paymentPhase === 'cancelled' && bookingId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Payment not completed</Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={styles.confirmButton} onPress={() => goToCheckout(bookingId)}>
          <Text style={styles.confirmButtonText}>Try payment again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Book {athlete.full_name}</Text>
      <Text style={styles.rate}>£{athlete.hourly_rate_gbp} for 1 hour</Text>

      <Text style={styles.sectionTitle}>Choose a time</Text>
      <View style={styles.slotList}>
        {slots.map((slot) => {
          const isSelected = selectedSlot?.getTime() === slot.date.getTime();
          return (
            <Pressable
              key={slot.date.toISOString()}
              style={[styles.slot, isSelected && styles.slotSelected]}
              onPress={() => setSelectedSlot(slot.date)}>
              <Text style={isSelected ? styles.slotTextSelected : undefined}>{slot.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {athlete.is_minor && (
        <View style={styles.safeguarding}>
          <Text style={styles.sectionTitle}>Junior athlete safeguarding</Text>
          <Text style={styles.safeguardingHint}>
            This athlete is under 18. Choose how the call will be safeguarded.
          </Text>
          <Pressable
            style={[
              styles.safeguardingOption,
              safeguardingMeasure === 'guardian_present' && styles.slotSelected,
            ]}
            onPress={() => setSafeguardingMeasure('guardian_present')}>
            <Text
              style={safeguardingMeasure === 'guardian_present' ? styles.slotTextSelected : undefined}>
              A parent/guardian will be present on the call
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.safeguardingOption,
              safeguardingMeasure === 'call_recorded' && styles.slotSelected,
            ]}
            onPress={() => setSafeguardingMeasure('call_recorded')}>
            <Text style={safeguardingMeasure === 'call_recorded' ? styles.slotTextSelected : undefined}>
              The call will be recorded
            </Text>
          </Pressable>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Pressable
        style={[styles.confirmButton, isSubmitting && styles.confirmButtonDisabled]}
        onPress={onConfirm}
        disabled={isSubmitting}>
        {isSubmitting ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.confirmButtonText}>Confirm and pay</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  container: {
    padding: 24,
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: Fonts.display,
  },
  rate: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts.mono,
    color: Brand.primary,
    marginBottom: 12,
  },
  sectionTitle: {
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
    marginTop: 12,
    marginBottom: 8,
  },
  slotList: {
    gap: 8,
  },
  slot: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  slotSelected: {
    borderColor: Brand.primary,
    backgroundColor: Brand.primaryMuted,
  },
  slotTextSelected: {
    color: Brand.primary,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  safeguarding: {
    marginTop: 8,
    gap: 8,
  },
  safeguardingHint: {
    opacity: 0.7,
    marginBottom: 4,
  },
  safeguardingOption: {
    borderWidth: 1,
    borderColor: Brand.border,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  error: {
    color: Brand.danger,
    marginTop: 12,
  },
  confirmButton: {
    backgroundColor: Brand.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  confirmButtonDisabled: {
    opacity: 0.6,
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
  successText: {
    textAlign: 'center',
    marginBottom: 12,
  },
});
