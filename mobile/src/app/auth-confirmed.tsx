import { useRouter } from 'expo-router';
import { ActionButton, AppScreen, Eyebrow, Notice, Wordmark } from '@/components/common';

export default function AuthConfirmedScreen() {
  const router = useRouter();
  return <AppScreen>
    <Wordmark /><Eyebrow>EMAIL CONFIRMED</Eyebrow>
    <Notice title="You’re ready to go" body="Your email is confirmed. Explore sessions and book your first conversation." />
    <ActionButton title="Explore athletes" onPress={() => router.replace('/(tabs)')} />
    <ActionButton title="View bookings" secondary onPress={() => router.replace('/(tabs)/bookings')} />
  </AppScreen>;
}
