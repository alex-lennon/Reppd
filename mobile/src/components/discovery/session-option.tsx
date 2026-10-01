import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SessionType } from '@/lib/types';
import { money } from '@/lib/directory';
import { colors, spacing } from '@/theme';

export function SessionOption({ session, onPress }: { session: SessionType; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={styles.row}><Text style={styles.title}>{session.title}</Text><Text style={styles.price}>{money(session.price_pence)}</Text></View>
    <Text style={styles.meta}>{session.minutes} MINUTES · VIDEO CALL</Text>
    <Text style={styles.description}>{session.description}</Text>
    <Text style={styles.link}>CHOOSE A TIME ↗</Text>
  </Pressable>;
}

const styles = StyleSheet.create({ card: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: spacing.md, gap: spacing.sm }, pressed: { opacity: 0.65 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }, title: { color: colors.ink, fontSize: 17, fontWeight: '800', flex: 1 }, price: { color: colors.ink, fontSize: 17, fontWeight: '900' }, meta: { color: colors.muted, fontSize: 10, letterSpacing: 0.8, fontWeight: '800' }, description: { color: colors.muted, lineHeight: 20, fontSize: 14 }, link: { color: colors.red, fontSize: 11, fontWeight: '900', letterSpacing: 0.7, marginTop: spacing.xs } });
