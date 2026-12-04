import { Pressable, StyleSheet, Text } from 'react-native';
import type { SessionType } from '@/lib/types';
import { money } from '@/lib/directory';
import { colors, spacing } from '@/theme';

export function SessionOption({ session, onPress }: { session: SessionType; onPress: () => void }) {
  const price = money(session.price_pence);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Book a ${session.minutes}-minute one-to-one call, ${price}`} onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <Text style={styles.title}>Book a {session.minutes}-minute 1:1 call</Text>
    <Text style={styles.price}>{price}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { minHeight: 58, alignItems: 'center', flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.booking, padding: spacing.md, borderRadius: 10 },
  pressed: { opacity: 0.75 },
  title: { color: colors.ink, fontSize: 14, fontWeight: '800', flex: 1, textAlign: 'center' },
  price: { color: colors.ink, fontSize: 16, fontWeight: '900' },
});
