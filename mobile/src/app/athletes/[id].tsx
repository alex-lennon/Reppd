import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, AppScreen, Eyebrow, Notice, SectionTitle, Wordmark } from '@/components/common';
import { SessionOption } from '@/components/discovery/session-option';
import { getPublishedTrainingOffers, type TrainingOffer } from '@/lib/training-offers';
import { getAthlete, money } from '@/lib/directory';
import type { Athlete } from '@/lib/types';
import { colors, spacing } from '@/theme';

function AthleteTrainingOffers({ athlete }: { athlete: Athlete }) {
  const [offers, setOffers] = useState<TrainingOffer[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const router = useRouter();
  useEffect(() => {
    let current = true;
    setError(false);
    void getPublishedTrainingOffers(athlete.id).then(data => { if (current) setOffers(data); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [athlete.id, retry]);
  if (error) return <Notice title="Training offers unavailable" body="Check your connection and try again."
    action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} />;
  if (!offers.length) return null;
  return <View style={styles.about}>
    <SectionTitle title="Training plans" />
    {offers.map(offer => <ActionButton key={offer.key} secondary
      title={`${offer.name} · ${money(offer.pence)}${offer.weeks === null ? ' / month' : ` · ${offer.weeks} ${offer.weeks === 1 ? 'week' : 'weeks'}`}`}
      onPress={() => router.push({ pathname: '/athletes/training/[id]', params: { id: athlete.id, offer: offer.key } })} />)}
  </View>;
}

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
    <View style={styles.top}><Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}><Text style={styles.back}>← ALL ATHLETES</Text></Pressable><Wordmark /></View>
    {status === 'loading' && <Notice title="Loading profile" body="Opening this approved athlete profile." />}
    {status === 'error' && <Notice title="Profile unavailable" body="We couldn’t load this athlete. Check your connection and try again." action={<ActionButton title="TRY AGAIN" onPress={() => void load()} secondary />} />}
    {status === 'missing' && <Notice title="Athlete not found" body="This profile is no longer available." action={<ActionButton title="BACK TO DISCOVER" onPress={() => router.replace('/(tabs)')} />} />}
    {status === 'ready' && athlete && <>
      <View style={styles.identity}>
        <Text accessibilityRole="header" style={styles.name}>{athlete.name}.</Text>
        {!!athlete.headline.trim() && athlete.headline.trim().toLowerCase() !== 'running' && <Text style={styles.headline}>{athlete.headline}</Text>}
        {!!athlete.achievements[0] && athlete.achievements[0].trim() !== athlete.headline.trim() && <Text style={styles.headline}>{athlete.achievements[0]}</Text>}
      </View>
      {athlete.image
        ? <Image accessibilityLabel={athlete.name} source={{ uri: athlete.image }} contentFit="cover" style={styles.photo} />
        : <View style={[styles.photo, styles.placeholder]}><Eyebrow>REPPD athlete</Eyebrow></View>}
      <View style={styles.about}>
        {athlete.sessions.length
          ? athlete.sessions.map((session) => <SessionOption key={session.id} session={session} onPress={() => router.push(`/session/${session.id}`)} />)
          : <Notice title="Sessions coming soon" body="This athlete is preparing their call options." />}
      </View>
      <AthleteTrainingOffers key={athlete.id} athlete={athlete} />
      {!!athlete.bio.trim() && <Text style={styles.bio}>{athlete.bio}</Text>}
      {!!athlete.achievements.length && <View style={styles.about}>
        <SectionTitle title="Achievements" />
        {athlete.achievements.map((item, index) => <Text key={`${index}-${item}`} style={styles.achievement}>{item}</Text>)}
      </View>}
    </>}
  </AppScreen>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  back: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  identity: { alignItems: 'center', gap: spacing.xs },
  name: { color: colors.ink, fontSize: 42, letterSpacing: -1.6, fontWeight: '900', textAlign: 'center', textTransform: 'uppercase' },
  headline: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  photo: { width: '100%', height: 242, backgroundColor: colors.surface, alignSelf: 'center' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  about: { gap: spacing.sm },
  bio: { color: colors.ink, fontSize: 16, lineHeight: 25, textAlign: 'center' },
  achievement: { color: colors.ink, fontSize: 14, lineHeight: 22, paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.line },
});
