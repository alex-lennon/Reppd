import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, AppScreen, Eyebrow, Notice, SectionTitle, Wordmark } from '@/components/common';
import { SessionOption } from '@/components/discovery/session-option';
import { getAthlete } from '@/lib/directory';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';

export default function AthleteProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'missing'>('loading');
  const load = useCallback(async () => {
    setStatus('loading');
    try { const result = await getAthlete(id); setAthlete(result); setStatus(result ? 'ready' : 'missing'); }
    catch { setStatus('error'); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  return <AppScreen>
    <View style={styles.top}><Pressable onPress={() => router.back()}><Text style={styles.back}>← ALL ATHLETES</Text></Pressable><Wordmark /></View>
    {status === 'loading' && <Notice title="Loading profile" body="Opening this approved athlete profile." />}
    {status === 'error' && <Notice title="Profile unavailable" body="We couldn’t load this athlete. Check your connection and try again." action={<ActionButton title="TRY AGAIN" onPress={() => void load()} secondary />} />}
    {status === 'missing' && <Notice title="Athlete not found" body="This profile is no longer available." action={<ActionButton title="BACK TO DISCOVER" onPress={() => router.replace('/(tabs)')} />} />}
    {status === 'ready' && athlete && <>
      <Eyebrow>REPPD ATHLETE / {athlete.location.toUpperCase()}</Eyebrow>
      <Eyebrow>{athlete.events.join(' / ') || 'RUNNING'}</Eyebrow>
      <Text style={styles.name}>{athlete.name.split(' ')[0].toUpperCase()}{'\n'}<Text style={styles.lastName}>{athlete.name.split(' ').slice(1).join(' ').toUpperCase()}.</Text></Text><Text style={styles.headline}>{athlete.headline}</Text>
      {athlete.image ? <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} /> : <View style={[styles.photo, styles.placeholder]}><Eyebrow>REPPD ATHLETE</Eyebrow><Text style={styles.placeholderName}>{athlete.name}</Text></View>}
      <Text style={styles.photoCaption}>THE PERSON BEHIND THE PERFORMANCE.</Text>
      {!!athlete.bests.length && <View style={styles.bests}>{athlete.bests.map((best) => <View style={styles.best} key={best.event}><Eyebrow>{best.event} / PB</Eyebrow><Text style={styles.bestTime}>{best.time}</Text></View>)}</View>}
      <View style={styles.about}><Eyebrow>IN THEIR WORDS</Eyebrow><Text style={styles.intro}>{athlete.intro}</Text><Text style={styles.bio}>{athlete.bio}</Text></View>
      {!!athlete.achievements.length && <View style={styles.about}><SectionTitle title="EXPERIENCE BEHIND THE ADVICE" />{athlete.achievements.map((item) => <Text key={item} style={styles.achievement}>↗  {item}</Text>)}</View>}
      <View style={styles.about}><Text style={styles.sectionHeading}>GOOD CONVERSATIONS START HERE</Text><View style={styles.tags}>{athlete.specialties.map((item) => <Text key={item} style={styles.tag}>{item}</Text>)}</View></View>
      <View style={styles.about}><SectionTitle title="YOUR NEXT CONVERSATION" /><Text style={styles.sectionCopy}>One-to-one. All about your running.</Text>
        {athlete.sessions.length ? athlete.sessions.map((session) => <SessionOption key={session.id} session={session} onPress={() => router.push(`/session/${session.id}`)} />) : <Notice title="Sessions coming soon" body={`${athlete.name.split(' ')[0]} is preparing session options. Please check back soon.`} />}
      </View>
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({ top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, back: { color: colors.ink, fontSize: 10, letterSpacing: 0.8, fontWeight: '900' }, name: { color: colors.ink, fontSize: 48, lineHeight: 46, letterSpacing: -2, fontWeight: '900' }, lastName: { color: colors.ink }, headline: { color: colors.muted, fontSize: 16, lineHeight: 23 }, photo: { width: '100%', height: 400, backgroundColor: colors.line }, placeholder: { backgroundColor: colors.lime, padding: spacing.lg, justifyContent: 'space-between' }, placeholderName: { color: colors.paper, fontSize: 42, lineHeight: 44, maxWidth: 230, fontWeight: '900' }, photoCaption: { color: colors.muted, fontSize: 9, letterSpacing: 1, fontWeight: '800' }, bests: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderColor: colors.line }, best: { flex: 1, minWidth: 130, paddingVertical: spacing.md, gap: spacing.xs }, bestTime: { color: colors.ink, fontSize: 24, fontWeight: '900' }, about: { gap: spacing.md }, intro: { color: colors.ink, fontSize: 26, lineHeight: 30, fontWeight: '800' }, bio: { color: colors.muted, fontFamily: 'Georgia', fontSize: 17, lineHeight: 26 }, achievement: { color: colors.ink, fontSize: 14, lineHeight: 22 }, sectionCopy: { color: colors.muted, fontSize: 14 }, sectionHeading: { color: colors.ink, fontSize: 17, fontWeight: '800' }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, tag: { borderWidth: 1, borderColor: colors.red, color: colors.ink, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 12 } });
