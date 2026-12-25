import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Notice } from '@/components/common';
import { loadOwnerCommission, type CommissionResult } from '@/lib/owner-commission';
import { colors, spacing } from '@/theme';

function money(pence: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
}

export function OwnerCommission({ userId, refreshKey, onOpenWebsite }: { userId: string; refreshKey: number; onOpenWebsite: () => void }) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; data: CommissionResult } | null>(null);
  const confirmedOwner = useRef(false);
  const requestKey = `${refreshKey}:${retry}`;

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setResult(null);
    void loadOwnerCommission(userId, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data.kind === 'available') confirmedOwner.current = true;
      if (data.kind === 'hidden') confirmedOwner.current = false;
      setResult({ key: requestKey, data });
    });
    return () => {
      controller.abort();
      setResult(null);
    };
  }, [userId, requestKey]));

  const reload = () => {
    setResult(null);
    setRetry(value => value + 1);
  };
  const data = result?.key === requestKey ? result.data : null;
  // On a fresh/unknown/denied account, do not disclose owner-only UI. When a
  // previously verified owner loses connectivity, hide numbers and offer retry.
  if (!data || data.kind === 'hidden') return null;
  if (data.kind === 'unavailable') return confirmedOwner.current ? <Notice
    title="Commission unavailable"
    body="Your totals could not be loaded. Try again or open your account on the website."
    action={<ActionButton title="Retry commission" secondary onPress={reload} />}
  /> : null;
  const { commission } = data;
  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>Commission earned</Text>
    <View style={styles.metrics}>
      <View style={styles.metric}><Text style={styles.label}>ALL TIME</Text><Text style={styles.amount}>{money(commission.allTimePence)}</Text></View>
      <View style={styles.metric}><Text style={styles.label}>THIS MONTH</Text><Text style={styles.amount}>{money(commission.monthPence)}</Text></View>
    </View>
    {commission.estimatedBookingCount > 0 && <Text style={styles.note}>Includes estimated commission for older bookings without a recorded fee.</Text>}
    <ActionButton title="Refresh commission" secondary onPress={reload} />
    <ActionButton title="Manage REPPD on website" secondary onPress={onOpenWebsite} />
  </View>;
}

const styles = StyleSheet.create({
  panel: { padding: spacing.lg, borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.surface, gap: spacing.md },
  heading: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metric: { flexGrow: 1, flexBasis: 100, flexShrink: 1, gap: spacing.xs },
  label: { color: colors.muted, fontSize: 11, letterSpacing: 0.7, fontWeight: '800' },
  amount: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
});
