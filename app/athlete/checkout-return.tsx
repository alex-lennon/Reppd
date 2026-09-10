import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Colors, Spacing, Typography } from '@/constants/Theme';
import { pollBookingConfirmed } from '@/lib/pollBookingConfirmed';

// Stripe Checkout redirects here after payment. On web this is a real
// full-page navigation (see book.tsx), so this screen owns the
// confirm-polling itself. On native, expo-web-browser's
// openAuthSessionAsync normally intercepts the redirect before it lands
// here — this exists as a safety net so native never shows a raw 404 if
// that races.
type ReturnPhase = 'checking' | 'confirmed' | 'pending' | 'cancelled';

export default function CheckoutReturnScreen() {
  const { outcome, bookingId } = useLocalSearchParams<{ outcome?: string; bookingId?: string }>();
  const router = useRouter();
  const [phase, setPhase] = useState<ReturnPhase>('checking');

  useEffect(() => {
    if (outcome !== 'success' || !bookingId) {
      setPhase('cancelled');
      return;
    }
    pollBookingConfirmed(bookingId).then((confirmed) => {
      setPhase(confirmed ? 'confirmed' : 'pending');
    });
  }, [outcome, bookingId]);

  if (phase === 'confirmed') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Booking confirmed</Text>
        <Text style={styles.text}>Your call is booked and paid.</Text>
        <Button label="Back to Browse" onPress={() => router.replace('/')} />
      </View>
    );
  }

  if (phase === 'pending') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Payment received</Text>
        <Text style={styles.text}>
          Confirming your booking — this can take a few seconds. Check Bookings shortly.
        </Text>
        <Button label="Go to Bookings" onPress={() => router.replace('/bookings')} />
      </View>
    );
  }

  if (phase === 'cancelled') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Payment not completed</Text>
        <Text style={styles.text}>You can try again from the athlete&apos;s booking page.</Text>
        <Button label="Back to Browse" onPress={() => router.replace('/')} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ActivityIndicator color={Colors.gold} />
      <Text style={styles.text}>Returning to Reppd…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.md,
    backgroundColor: Colors.background,
  },
  title: {
    fontFamily: Typography.bodyBold,
    fontSize: Typography.size.h2,
    color: Colors.textPrimary,
  },
  text: {
    fontFamily: Typography.body,
    fontSize: Typography.size.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
