import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ActionButton, AppScreen, Notice, Wordmark } from '@/components/common';
import { AthleteCard } from '@/components/discovery/athlete-card';
import { DirectoryFilters } from '@/components/discovery/filters';
import { listAthletes } from '@/lib/directory';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';

export default function DiscoverScreen() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    try { setAthletes(await listAthletes()); setStatus('ready'); }
    catch { setStatus('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const results = useMemo(() => athletes.filter((athlete) =>
    `${athlete.name} ${athlete.location} ${athlete.events.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [athletes, query]);
  const single = results.length === 1;
  const twoColumns = width >= 340 && fontScale <= 1.25 && !single;

  return <AppScreen>
    <View style={styles.top}><Wordmark /></View>
    {status === 'loading' && <Notice title="Loading athletes" body="Finding approved REPPD profiles." />}
    {status === 'error' && <Notice title="Directory unavailable" body="Check your connection and try again." action={<ActionButton title="Try again" onPress={() => void load()} secondary />} />}
    {status === 'ready' && athletes.length === 0 && <Notice title="The start list is taking shape" body="Approved athletes will appear here." />}
    {status === 'ready' && athletes.length > 0 && <>
      <DirectoryFilters query={query} onQuery={setQuery} />
      <Text accessibilityLiveRegion="polite" style={styles.count}>{results.length} {results.length === 1 ? 'athlete' : 'athletes'} to learn from</Text>
      {results.length ? <View style={[styles.list, single && styles.single]}>
        {results.map((athlete) => <View key={athlete.id} style={single ? styles.singleResult : twoColumns ? styles.half : styles.full}>
          <AthleteCard athlete={athlete} onPress={() => router.push(`/athletes/${athlete.id}`)} />
        </View>)}
      </View> : <Notice title="No runners in this lane" body="Try another name, location or event." action={<ActionButton title="Clear search" onPress={() => setQuery('')} secondary />} />}
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, paddingBottom: spacing.sm },
  count: { color: colors.muted, fontSize: 13 },
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: '4%', rowGap: spacing.md, alignItems: 'flex-start' },
  single: { justifyContent: 'center' },
  singleResult: { width: '78%', maxWidth: 356 },
  half: { width: '48%' },
  full: { width: '100%' },
});
