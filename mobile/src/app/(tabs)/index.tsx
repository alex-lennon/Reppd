import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, AppScreen, Eyebrow, Notice, SectionTitle, Wordmark } from '@/components/common';
import { AthleteCard } from '@/components/discovery/athlete-card';
import { DirectoryFilters } from '@/components/discovery/filters';
import { listAthletes } from '@/lib/directory';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';

export default function DiscoverScreen() {
  const router = useRouter();
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [query, setQuery] = useState('');
  const [event, setEvent] = useState('All events');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const load = useCallback(async () => {
    setStatus('loading');
    try { setAthletes(await listAthletes()); setStatus('ready'); }
    catch { setStatus('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const results = useMemo(() => athletes.filter((athlete) =>
    (event === 'All events' || athlete.events.includes(event)) &&
    `${athlete.name} ${athlete.location} ${athlete.headline} ${athlete.events.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [athletes, event, query]);

  return <AppScreen>
    <View style={styles.top}><Wordmark /><Eyebrow>UK RUNNING / REAL EXPERIENCE</Eyebrow></View>
    <View style={styles.hero}><Text style={styles.heroTitle}>BOOK TIME{'\n'}WITH AN ATHLETE.</Text><Text style={styles.heroCopy}>One-to-one conversations with elite runners. Find your next step.</Text></View>
    <View style={styles.intro}><Eyebrow>THE PEOPLE BEHIND THE PERFORMANCES</Eyebrow><Text style={styles.introTitle}>Find your <Text style={styles.italic}>athlete.</Text></Text><Text style={styles.body}>Different distances. Shared ambition. Find the experience that speaks to your next goal.</Text></View>
    <SectionTitle title="THE START LIST" right={<Text style={styles.count}>{status === 'ready' ? `${results.length} ATHLETES` : ''}</Text>} />
    {status === 'loading' && <Notice title="Loading athletes" body="Finding approved REPPD profiles and session options." />}
    {status === 'error' && <Notice title="Directory unavailable" body="We couldn’t load the approved athlete list. Check your connection and try again." action={<ActionButton title="TRY AGAIN" onPress={() => void load()} secondary />} />}
    {status === 'ready' && athletes.length === 0 && <Notice title="The start list is taking shape" body="Accepted athlete profiles will appear here when they are ready." />}
    {status === 'ready' && athletes.length > 0 && <>
      <DirectoryFilters query={query} onQuery={setQuery} event={event} onEvent={setEvent} />
      {results.length ? <View style={styles.list}>{results.map((athlete) => <AthleteCard key={athlete.id} athlete={athlete} onPress={() => router.push(`/athletes/${athlete.id}`)} />)}</View> : <Notice title="No athletes in this lane" body="Try another name, location or event." action={<Pressable onPress={() => { setQuery(''); setEvent('All events'); }}><Text style={styles.reset}>CLEAR FILTERS ↗</Text></Pressable>} />}
    </>}
    <View style={styles.manifesto}><Eyebrow>REPPD / 001</Eyebrow><Text style={styles.manifestoTitle}>TIME IS THE PRODUCT.</Text><Text style={styles.body}>Talk training, racing or getting started. You don’t need to be fast to book a call.</Text></View>
  </AppScreen>;
}

const styles = StyleSheet.create({ top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, hero: { backgroundColor: colors.ink, padding: spacing.lg, marginHorizontal: -spacing.lg, gap: spacing.md }, heroTitle: { color: colors.paper, fontSize: 42, lineHeight: 41, letterSpacing: -1.8, fontWeight: '900' }, heroCopy: { color: colors.paper, fontSize: 15, lineHeight: 22, maxWidth: 300 }, intro: { gap: spacing.sm }, introTitle: { color: colors.ink, fontWeight: '900', fontSize: 38, letterSpacing: -1.5 }, italic: { fontFamily: 'Georgia', fontStyle: 'italic', fontWeight: '400' }, body: { color: colors.muted, fontSize: 14, lineHeight: 21 }, count: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 }, list: { gap: spacing.lg }, manifesto: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.lg, gap: spacing.md }, manifestoTitle: { color: colors.ink, fontSize: 34, fontWeight: '900', letterSpacing: -1.3 }, reset: { color: colors.red, fontSize: 12, fontWeight: '900' } });
