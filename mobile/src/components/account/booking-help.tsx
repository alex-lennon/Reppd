import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/common';
import { athleteNoShowDraft } from '@/lib/booking-support';
import type { BookingDetail } from '@/lib/bookings';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';

export function BookingHelp({ booking, userId, now }: { booking: BookingDetail; userId: string; now: number }) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const opening = useRef(false);
  if (!userId || (booking.runner_id !== userId && booking.athlete_id !== userId)) return null;
  const draft = athleteNoShowDraft(booking, userId, now);

  async function open(action: () => Promise<unknown>) {
    if (opening.current) return;
    opening.current = true;
    setBusy(true);
    setFailed(false);
    try { await action(); }
    catch { setFailed(true); }
    finally { opening.current = false; setBusy(false); }
  }

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>Help with this booking</Text>
    {draft && <>
      <Text style={styles.body}>If your athlete did not attend, you can ask support to review the missed call. Opening an email draft does not send it or request a refund automatically.</Text>
      <ActionButton title="Report an athlete no-show" secondary disabled={busy} onPress={() => {
        const currentDraft = athleteNoShowDraft(booking, userId, Date.now());
        if (currentDraft) void open(() => Linking.openURL(currentDraft));
      }} />
    </>}
    <ActionButton title="Get booking help on website" secondary disabled={busy} onPress={() => void open(() => openReppdPath('/support'))} />
    <ActionButton title="Report a safety concern" secondary disabled={busy} onPress={() => void open(() => openReppdPath('/safety'))} />
    <Text style={styles.body}>If you are in immediate danger, contact local emergency services first.</Text>
    {failed && <Text accessibilityRole="alert" style={styles.body}>Could not open the link. Try again or visit REPPD Support on the website.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, padding: spacing.lg, gap: spacing.md, borderRadius: 18 },
  title: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
});
