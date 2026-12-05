import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice, Eyebrow } from '@/components/common';
import { getAthlete, money } from '@/lib/directory';
import { getPublishedTrainingOffers, hasPendingTrainingRequest, trainingOfferPath, type TrainingOffer } from '@/lib/training-offers';
import { openReppdPath } from '@/lib/web';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

type OfferView = { athleteName: string; path: string; offer: TrainingOffer; pending: boolean };

export default function TrainingOfferScreen() {
  const { id, offer: key } = useLocalSearchParams<{ id: string; offer: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<OfferView>();
  const [problem, setProblem] = useState('');
  const [webError, setWebError] = useState(false);
  const [sample, setSample] = useState(false);
  const [retry, setRetry] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    let current = true;
    setData(undefined);
    setProblem('');
    if (authLoading) return;
    void (async () => {
      const athlete = typeof id === 'string' ? await getAthlete(id) : null;
      if (!athlete) throw new Error('This athlete is unavailable.');
      const offer = (await getPublishedTrainingOffers(athlete.id)).find(item => item.key === key);
      if (!offer) throw new Error('This offer is no longer available.');
      const pending = userId ? await hasPendingTrainingRequest(userId, athlete.id, offer.key) : false;
      return { athleteName: athlete.name, path: trainingOfferPath(athlete.slug, offer.key), offer, pending };
    })().then(value => { if (current) setData(value); }).catch(cause => {
      if (current) setProblem(cause instanceof Error ? cause.message : 'Please try again.');
    });
    return () => { current = false; };
  }, [id, key, userId, authLoading, retry]);

  return <AppScreen>
    <ActionButton title="Back to profile" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
    {problem ? <Notice title="Offer unavailable" body={problem} action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} /> :
      !data ? <Notice title="Loading offer" body="Opening the athlete’s training offer." /> : <>
        <Eyebrow>{data.athleteName}</Eyebrow>
        <Text accessibilityRole="header" style={styles.heading}>{data.offer.name}</Text>
        <View style={styles.card}>
          <Text style={styles.price}>{money(data.offer.pence)} {data.offer.weeks === null ? 'per month' : `· ${data.offer.weeks} ${data.offer.weeks === 1 ? 'week' : 'weeks'}`}</Text>
          {data.pending ? <>
            <Text style={styles.copy}>Awaiting coach response</Text>
            <ActionButton title="View request" onPress={() => router.push('/training-plans')} />
          </> : <>
            <ActionButton title="Request on Reppd website" onPress={() => {
              setWebError(false);
              void openReppdPath(data.path).catch(() => setWebError(true));
            }} />
            <Text style={styles.copy}>No payment is taken when you send a request.</Text>
            {webError ? <Text accessibilityRole="alert" style={styles.copy}>The request page couldn’t be opened. Try again.</Text> : null}
          </>}
        </View>
        <Text accessibilityRole="header" style={styles.title}>What’s included</Text>
        <Text style={styles.copy}>{data.offer.weeks === null
          ? 'Get a personalised plan, log workouts and read your coach’s feedback in Training Plans. Agree how often you’ll check in with your coach.'
          : 'A personalised training block for your goal. View approved workouts, log sessions and read replies from your coach.'}</Text>
        {data.offer.weeks !== null && <>
          <ActionButton title={sample ? 'Hide sample week' : 'Sample week'} secondary onPress={() => setSample(!sample)} />
          {sample && <Notice title="Illustrative only" body={'Monday: easy run\nWednesday: quality session\nFriday: recovery or rest\nSunday: long run'} />}
        </>}
        <Text style={styles.copy}>Your coach can accept or decline. Follow their response in Training Plans.</Text>
      </>}
  </AppScreen>;
}
const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 38, fontWeight: '900' },
  price: { color: colors.ink, fontSize: 22, fontWeight: '800' },
  title: { color: colors.ink, fontSize: 21, fontWeight: '800' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  card: { borderWidth: 1, borderColor: colors.line, padding: spacing.md, gap: spacing.md, borderRadius: 14 },
});
