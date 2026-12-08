import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice, Eyebrow } from '@/components/common';
import { getCurrentMember } from '@/lib/bookings';
import { manageTrainingRequest, nativeTrainingRequests, type RequestResult } from '@/lib/training-requests-api';
import { getAthlete, money } from '@/lib/directory';
import { getPublishedTrainingOffers, hasPendingTrainingRequest, trainingOfferPath, type TrainingOffer } from '@/lib/training-offers';
import { openReppdPath } from '@/lib/web';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

type OfferView = { athleteName: string; slug: string; path: string; offer: TrainingOffer; pending: boolean; runner: boolean };

export default function TrainingOfferScreen() {
  const { id, offer: key } = useLocalSearchParams<{ id: string; offer: string }>();
  const { user, loading } = useAuth();
  return <TrainingOffer key={JSON.stringify([user?.id, id, key])} id={id} offerKey={key} authLoading={loading} />;
}

function TrainingOffer({ id, offerKey: key, authLoading }: { id?: string; offerKey?: string; authLoading: boolean }) {
  const { user, session } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<OfferView>();
  const [problem, setProblem] = useState('');
  const [webError, setWebError] = useState(false);
  const [sample, setSample] = useState(false);
  const [retry, setRetry] = useState(0);
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState<RequestResult | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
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
      const [pending, member] = await Promise.all([
        userId ? hasPendingTrainingRequest(userId, athlete.id, offer.key) : false,
        nativeTrainingRequests && userId ? getCurrentMember(userId) : null,
      ]);
      return { athleteName: athlete.name, slug: athlete.slug, path: trainingOfferPath(athlete.slug, offer.key),
        offer, pending, runner: member?.data?.role === 'runner' };
    })().then(value => { if (current) setData(value); }).catch(cause => {
      if (current) setProblem(cause instanceof Error ? cause.message : 'Please try again.');
    });
    return () => { current = false; };
  }, [id, key, userId, authLoading, retry]);

  async function submitRequest() {
    if (!data || data.pending || !data.runner || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setOutcome(null);
    const { key: offerKey, name, weeks, pence } = data.offer;
    const result = await manageTrainingRequest(session?.access_token ?? '', {
      action: 'create', slug: data.slug, key: offerKey, name, weeks, pence, note: note.trim(),
    });
    if (result === 'saved' || result === 'existing') {
      setData(current => current ? { ...current, pending: true } : current);
      setNote('');
    }
    setOutcome(result);
    setBusy(false);
    submitting.current = false;
  }

  return <AppScreen>
    <ActionButton title="Back to profile" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
    {problem ? <Notice title="Offer unavailable" body={problem} action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} /> :
      !data ? <Notice title="Loading offer" body="Opening the athlete’s training offer." /> : <>
        <Eyebrow>{data.athleteName}</Eyebrow>
        <Text accessibilityRole="header" style={styles.heading}>{data.offer.name}</Text>
        <View style={styles.card}>
          <Text style={styles.price}>{money(data.offer.pence)} {data.offer.weeks === null ? 'per month' : `· ${data.offer.weeks} ${data.offer.weeks === 1 ? 'week' : 'weeks'}`}</Text>
          {data.pending ? <>
            <Text accessibilityLiveRegion="polite" style={styles.copy}>{outcome === 'saved' ? 'Request sent. You haven’t been charged.' : 'Awaiting coach response'}</Text>
            <ActionButton title="View request" onPress={() => router.push('/training-plans')} />
          </> : <>
            {nativeTrainingRequests && data.runner && outcome !== 'website' ? <>
              <Text style={styles.copy}>Message to your coach (optional)</Text>
              <TextInput accessibilityLabel="Message to your coach" value={note} onChangeText={setNote}
                maxLength={500} multiline editable={!busy} style={styles.input} />
              <ActionButton title="Send training request" busy={busy} disabled={outcome === 'changed'} onPress={() => void submitRequest()} />
              {outcome === 'changed' ? <>
                <Text accessibilityRole="alert" style={styles.copy}>This offer changed. Reload it before sending your request.</Text>
                <ActionButton title="Reload offer" secondary onPress={() => { setOutcome(null); setRetry(n => n + 1); }} />
              </> : null}
              {outcome === 'sign-in' ? <Text accessibilityRole="alert" style={styles.copy}>Sign in again before sending a request.</Text> : null}
              {outcome === 'runner-only' ? <Text accessibilityRole="alert" style={styles.copy}>Use a runner account to request training.</Text> : null}
              {outcome === 'unconfirmed' ? <>
                <Text accessibilityRole="alert" style={styles.copy}>We couldn’t confirm your request. Check Training Plans before trying again.</Text>
                <ActionButton title="Check training requests" secondary onPress={() => router.push('/training-plans')} />
              </> : null}
            </> : <>
              {outcome === 'website' && note ? <Text style={styles.copy}>Your note wasn’t sent. Copy it if you want to use it on the website.</Text> : null}
              {outcome === 'website' && note ? <Text selectable style={styles.copy}>{note}</Text> : null}
              <ActionButton title="Request on Reppd website" onPress={() => {
                setWebError(false);
                void openReppdPath(data.path).catch(() => setWebError(true));
              }} />
              {webError ? <Text accessibilityRole="alert" style={styles.copy}>The request page couldn’t be opened. Try again.</Text> : null}
            </>}
            <Text style={styles.copy}>No payment is taken when you send a request.</Text>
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
  input: { minHeight: 84, borderWidth: 1, borderColor: colors.line, color: colors.ink, borderRadius: 8, padding: spacing.sm, fontSize: 16, textAlignVertical: 'top' },
  card: { borderWidth: 1, borderColor: colors.line, padding: spacing.md, gap: spacing.md, borderRadius: 14 },
});
