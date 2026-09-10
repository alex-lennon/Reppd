import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Colors, Radius, Spacing, Typography } from '@/constants/Theme';
import { useAuth } from '@/contexts/AuthProvider';
import { getFunctionErrorMessage } from '@/lib/functionsError';
import { pollBookingConfirmed } from '@/lib/pollBookingConfirmed';
import { supabase } from '@/lib/supabase';
import type { AthleteDirectoryEntry, MinorSafeguardingMeasure } from '@/types/database';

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
        <ActivityIndicator color={Colors.gold} />
      </View>
    );
  }

  if (!athlete) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bodyText}>{error ?? 'Athlete not found.'}</Text>
      </View>
    );
  }

  if (!athlete.stripe_onboarding_complete) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bodyText}>{athlete.full_name} isn&apos;t accepting bookings yet.</Text>
      </View>
    );
  }

  if (paymentPhase === 'confirmed') {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Booking confirmed</Text>
        <Text style={styles.successText}>Your call with {athlete.full_name} is booked and paid.</Text>
        <Button label="Back to Browse" onPress={() => router.replace('/')} />
      </View>
    );
  }

  if (paymentPhase === 'awaiting_confirmation') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.gold} />
        <Text style={styles.successText}>
          Payment received — confirming your booking. This can take a few seconds.
        </Text>
        <Button label="Back to Browse" onPress={() => router.replace('/')} />
      </View>
    );
  }

  if (paymentPhase === 'redirecting') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={Colors.gold} />
        <Text style={styles.bodyText}>Opening secure payment…</Text>
      </View>
    );
  }

  if (paymentPhase === 'cancelled' && bookingId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Payment not completed</Text>
        {error && <Text style={styles.error}>{error}</Text>}
        <Button label="Try payment again" onPress={() => goToCheckout(bookingId)} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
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
              <Text style={isSelected ? styles.slotTextSelected : styles.slotText}>{slot.label}</Text>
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
              style={
                safeguardingMeasure === 'guardian_present' ? styles.slotTextSelected : styles.slotText
              }>
              A parent/guardian will be present on the call
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.safeguardingOption,
              safeguardingMeasure === 'call_recorded' && styles.slotSelected,
            ]}
            onPress={() => setSafeguardingMeasure('call_recorded')}>
            <Text
              style={safeguardingMeasure === 'call_recorded' ? styles.slotTextSelected : styles.slotText}>
              The call will be recorded
            </Text>
          </Pressable>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      <Button
        label="Confirm and pay"
        onPress={onConfirm}
        loading={isSubmitting}
        disabled={isSubmitting}
        style={styles.confirmButton}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: Colors.background,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
    backgroundColor: Colors.background,
  },
  container: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.sm,
  },
  bodyText: {
    fontFamily: Typography.body,
    color: Colors.textSecondary,
  },
  title: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h2,
    color: Colors.textPrimary,
  },
  rate: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.bodyLarge,
    color: Colors.gold,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    ...Typography.eyebrow,
    color: Colors.gold,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  slotList: {
    gap: Spacing.sm,
  },
  slot: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
  },
  slotSelected: {
    borderColor: Colors.gold,
    backgroundColor: 'rgba(212, 160, 44, 0.12)',
  },
  slotText: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textPrimary,
  },
  slotTextSelected: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.body,
    color: Colors.gold,
  },
  safeguarding: {
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  safeguardingHint: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  safeguardingOption: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.md,
  },
  error: {
    fontFamily: Typography.body,
    fontSize: Typography.size.small,
    color: Colors.danger,
    marginTop: Spacing.md,
  },
  confirmButton: {
    marginTop: Spacing.xl,
  },
  successText: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
});
