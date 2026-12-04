import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BookingRecord } from '@/lib/bookings';
import { colors, spacing } from '@/theme';

function money(pence: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
}

export function BookingCard({ booking, perspective, onPayment, onManage, onVideo }: {
  booking: BookingRecord;
  perspective: 'runner' | 'athlete';
  onPayment: () => void;
  onManage: () => void;
  onVideo: () => void;
}) {
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(booking.starts_at));
  const label = perspective === 'runner'
    ? booking.athlete_name || 'Your athlete'
    : booking.runner_name || 'Your client';
  const title = booking.title || 'REPPD session';
  return <View style={styles.card}>
    <View style={styles.top}><Text style={styles.status}>{booking.status.toUpperCase()}</Text><Text style={styles.date}>{date}</Text></View>
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.person}>{perspective === 'runner' ? 'WITH ' : 'BOOKED BY '}{label}</Text>
    <View style={styles.bottom}><Text style={styles.price}>{money(booking.price_pence)}</Text><Text style={styles.payment}>{booking.payment_status.replaceAll('_', ' ')}</Text></View>
    {booking.status === 'confirmed' && <Pressable accessibilityRole="button" onPress={onVideo} style={styles.link}><Text style={styles.linkText}>JOIN VIDEO CALL ↗</Text></Pressable>}
    <View style={styles.actions}>
      {perspective === 'runner' && ['unpaid', 'failed'].includes(booking.payment_status) && !['cancelled', 'declined'].includes(booking.status) && <Pressable accessibilityRole="button" onPress={onPayment} style={styles.action}><Text style={styles.actionText}>PAY SECURELY ↗</Text></Pressable>}
      {['confirmed', 'requested'].includes(booking.status) && <Pressable accessibilityRole="button" onPress={onManage} style={[styles.action, styles.secondary]}><Text style={[styles.actionText, styles.secondaryText]}>{perspective === 'athlete' && booking.status === 'requested' ? 'MANAGE REQUEST ↗' : 'MANAGE BOOKING ↗'}</Text></Pressable>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, gap: spacing.sm },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  status: { color: colors.accent, fontSize: 10, letterSpacing: 1, fontWeight: '900' },
  date: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  title: { color: colors.ink, fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
  person: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.line, paddingTop: spacing.sm },
  price: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  payment: { color: colors.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  link: { backgroundColor: colors.ink, padding: spacing.md, alignItems: 'center' },
  linkText: { color: colors.paper, fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  action: { minHeight: 42, justifyContent: 'center', paddingHorizontal: spacing.md, backgroundColor: colors.accent },
  actionText: { color: colors.paper, fontWeight: '900', fontSize: 11, letterSpacing: 0.4 },
  secondary: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.ink },
  secondaryText: { color: colors.ink },
});
