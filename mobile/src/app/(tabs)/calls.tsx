import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice } from '@/components/common';
import { callAccess, getUpcomingCalls, type BookingRecord } from '@/lib/bookings';
import { hasSupabaseConfig } from '@/lib/supabase';
import { openReppdPath } from '@/lib/web';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

const dateTime = new Intl.DateTimeFormat(undefined, {
  weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

function UpcomingCalls({ userId }: { userId: string }) {
  const router = useRouter();
  const [calls, setCalls] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [joinFailed, setJoinFailed] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    let current = true;
    setNow(Date.now());
    setLoading(true);
    setError(false);
    void getUpcomingCalls(userId).then(({ data, error: queryError }) => {
      if (!current) return;
      setCalls(data ?? []);
      setError(Boolean(queryError));
    }).catch(() => { if (current) setError(true); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [userId, retry]));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const visible = calls.filter(call => (call.runner_id === userId || call.athlete_id === userId) &&
    ['ready', 'soon'].includes(callAccess(call, now).state));
  if (loading) return <ActivityIndicator accessibilityLabel="Loading calls" color={colors.ink} />;
  if (error) return <Notice title="Calls unavailable" body="Check your connection and try again." action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n + 1)} />} />;
  if (!visible.length) return <Notice title="No upcoming calls" body="Confirmed video sessions will appear here." action={<ActionButton title="Browse athletes" onPress={() => router.push('/')} />} />;

  return <View style={styles.list}>
    {visible.map(call => {
      const access = callAccess(call, now);
      const other = call.runner_id === userId ? call.athlete_name || 'Your athlete' : call.runner_name || 'Your runner';
      return <View key={call.id} style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>{call.title || 'REPPD session'}</Text>
        <Text style={styles.copy}>With {other}</Text>
        <Text style={styles.copy}>{dateTime.format(new Date(call.starts_at))}</Text>
        {access.state === 'soon' && <Text accessibilityLiveRegion="polite" style={styles.info}>Join from {time.format(access.opensAt)}.</Text>}
        {access.state === 'ready' && <>
          <ActionButton title="Join private video call" onPress={() => {
            if (callAccess(call, Date.now()).state !== 'ready') return setNow(Date.now());
            setJoinFailed(null);
            void openReppdPath(`/video/${encodeURIComponent(call.id)}`).catch(() => setJoinFailed(call.id));
          }} />
          <Text style={styles.copy}>Opens REPPD on the web. You may need to sign in there.</Text>
          {joinFailed === call.id && <Text accessibilityRole="alert" style={styles.error}>Couldn’t open the call. Please try again.</Text>}
        </>}
      </View>;
    })}
    <ActionButton title="All bookings" secondary onPress={() => router.push('/bookings')} />
  </View>;
}

export default function CallsScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  return <AppScreen>
    <Text accessibilityRole="header" style={styles.heading}>Calls</Text>
    <Text style={styles.copy}>Your upcoming video sessions.</Text>
    {loading ? <ActivityIndicator accessibilityLabel="Loading account" color={colors.ink} /> :
      !hasSupabaseConfig ? <Notice title="Calls unavailable" body="This version isn’t connected to REPPD yet." /> :
      user ? <UpcomingCalls key={user.id} userId={user.id} /> :
      <Notice title="Sign in to view your calls" body="Your booked video sessions will appear here."
        action={<ActionButton title="Log in" onPress={() => router.push({ pathname: '/login', params: { returnTab: 'calls' } })} />} />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 39, lineHeight: 43, fontWeight: '900', letterSpacing: -1.4 },
  title: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  info: { color: colors.accent, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14 },
  list: { gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
});
