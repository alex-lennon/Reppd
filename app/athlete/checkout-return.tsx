import { ActivityIndicator, StyleSheet } from 'react-native';

import { Text, View } from '@/components/Themed';

// Stripe Checkout redirects here after payment. expo-web-browser's
// openAuthSessionAsync normally intercepts this before it fully loads, but
// this exists as a safety net so it never shows a raw 404 if that races.
export default function CheckoutReturnScreen() {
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
    gap: 12,
  },
  text: {
    opacity: 0.7,
  },
});
