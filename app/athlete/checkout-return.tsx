import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';
import { pollBookingConfirmed } from '@/lib/pollBookingConfirmed';
import { Brand } from '@/constants/Brand';
import { Fonts } from '@/constants/Fonts';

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
        <Pressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Back to Browse</Text>
        </Pressable>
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
        <Pressable style={styles.button} onPress={() => router.replace('/bookings')}>
          <Text style={styles.buttonText}>Go to Bookings</Text>
        </Pressable>
      </View>
    );
  }

  if (phase === 'cancelled') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Payment not completed</Text>
        <Text style={styles.text}>You can try again from the athlete&apos;s booking page.</Text>
        <Pressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Back to Browse</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ActivityIndicator />
      <Text style={styles.text}>Returning to Reppd…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    fontFamily: Fonts.display,
  },
  text: {
    textAlign: 'center',
    opacity: 0.8,
  },
  button: {
    backgroundColor: Brand.primary,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: Fonts.bodyBold,
  },
});
