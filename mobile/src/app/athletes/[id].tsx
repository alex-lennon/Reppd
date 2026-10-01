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
      <Eyebrow>{athlete.events.join(' / ') || 'RUNNING'} · {athlete.location}</Eyebrow>
      <Text style={styles.name}>{athlete.name.toUpperCase()}.</Text><Text style={styles.headline}>{athlete.headline}</Text>
      {athlete.image ? <Image source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} /> : <View style={[styles.photo, styles.placeholder]}><Eyebrow>REPPD ATHLETE</Eyebrow><Text style={styles.placeholderName}>{athlete.name}</Text></View>}
      <View style={styles.about}><Eyebrow>IN THEIR WORDS</Eyebrow><Text style={styles.bio}>{athlete.bio}</Text></View>
      {!!athlete.achievements.length && <View style={styles.about}><SectionTitle title="EXPERIENCE BEHIND THE ADVICE" />{athlete.achievements.map((item) => <Text key={item} style={styles.achievement}>↗  {item}</Text>)}</View>}
      <View style={styles.about}><SectionTitle title="YOUR NEXT CONVERSATION" /><Text style={styles.sectionCopy}>One-to-one. All about your running.</Text>
        {athlete.sessions.length ? athlete.sessions.map((session) => <SessionOption key={session.id} session={session} onPress={() => router.push(`/session/${session.id}`)} />) : <Notice title="Sessions coming soon" body={`${athlete.name.split(' ')[0]} is preparing session options. Please check back soon.`} />}
      </View>
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({ top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, back: { color: colors.ink, fontSize: 10, letterSpacing: 0.8, fontWeight: '900' }, name: { color: colors.ink, fontSize: 43, lineHeight: 43, letterSpacing: -1.8, fontWeight: '900' }, headline: { color: colors.muted, fontSize: 16, lineHeight: 23 }, photo: { width: '100%', height: 340, backgroundColor: colors.line }, placeholder: { backgroundColor: colors.lime, padding: spacing.lg, justifyContent: 'space-between' }, placeholderName: { color: colors.ink, fontSize: 42, lineHeight: 44, maxWidth: 230, fontWeight: '900' }, about: { gap: spacing.md }, bio: { color: colors.ink, fontFamily: 'Georgia', fontSize: 20, lineHeight: 29 }, achievement: { color: colors.ink, fontSize: 14, lineHeight: 22 }, sectionCopy: { color: colors.muted, fontSize: 14 } });
