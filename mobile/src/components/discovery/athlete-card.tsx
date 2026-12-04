import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';
import { money } from '@/lib/directory';

export function AthleteCard({ athlete, onPress }: { athlete: Athlete; onPress: () => void }) {
  const price = athlete.sessions.length ? Math.min(...athlete.sessions.map((session) => session.price_pence)) : null;
  const priceLabel = price === null ? 'Coming soon' : `From ${money(price)}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`View ${athlete.name}, ${priceLabel}`} onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <Text style={styles.name}>{athlete.name}</Text>
    {athlete.image
      ? <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} />
      : <View style={[styles.photo, styles.blank]}><Text style={styles.blankLabel}>REPPD athlete</Text></View>}
    <Text style={styles.price}>{priceLabel}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.xs, paddingVertical: spacing.sm, borderColor: colors.line, borderWidth: 1, borderRadius: 12, backgroundColor: colors.paper },
  pressed: { opacity: 0.78 },
  photo: { width: '100%', aspectRatio: 4 / 5, backgroundColor: colors.surface, borderRadius: 8 },
  blank: { alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
  blankLabel: { fontSize: 12, textAlign: 'center', color: colors.muted },
  name: { color: colors.ink, fontWeight: '900', fontSize: 16, textAlign: 'center', textTransform: 'uppercase' },
  price: { color: colors.ink, fontWeight: '700', fontSize: 12, textAlign: 'center' },
});
