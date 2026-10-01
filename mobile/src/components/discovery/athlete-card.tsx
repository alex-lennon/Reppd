import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';
import { money } from '@/lib/directory';

export function AthleteCard({ athlete, onPress }: { athlete: Athlete; onPress: () => void }) {
  const price = athlete.sessions.length ? Math.min(...athlete.sessions.map((session) => session.price_pence)) : null;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    {athlete.image ? <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} /> : <View style={[styles.photo, styles.blank]}><Text style={styles.blankLabel}>REPPD ATHLETE</Text><Text style={styles.blankName}>{athlete.name}</Text></View>}
    <View style={styles.meta}><Text style={styles.metaText}>{athlete.events[0] || 'RUNNING'}</Text><Text style={styles.metaText}>{athlete.location}</Text></View>
    <Text style={styles.name}>{athlete.name}</Text><Text style={styles.headline}>{athlete.headline}</Text>
    <View style={styles.bottom}><Text style={styles.note}>ONE-TO-ONE SESSIONS</Text><Text style={styles.price}>{price === null ? 'COMING SOON' : `FROM ${money(price)}`}</Text></View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, paddingBottom: spacing.md }, pressed: { opacity: 0.78 },
  photo: { width: '100%', height: 290, backgroundColor: colors.line },
  blank: { backgroundColor: colors.lime, padding: spacing.md, justifyContent: 'space-between' },
  blankLabel: { fontSize: 10, letterSpacing: 1.2, fontWeight: '800', color: colors.ink },
  blankName: { fontSize: 36, lineHeight: 38, fontWeight: '900', color: colors.ink, maxWidth: 190 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  metaText: { fontSize: 10, letterSpacing: 0.7, color: colors.muted, fontWeight: '800', textTransform: 'uppercase' },
  name: { color: colors.ink, fontWeight: '900', fontSize: 25, letterSpacing: -0.7 },
  headline: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  bottom: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm, flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  note: { fontSize: 9, color: colors.muted, letterSpacing: 0.5, fontWeight: '700' },
  price: { fontSize: 10, color: colors.ink, fontWeight: '900' },
});
