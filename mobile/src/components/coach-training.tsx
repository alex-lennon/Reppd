import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, Notice } from '@/components/common';
import { getCoachCheckIns, getCoachTraining, saveCoachWorkoutReply, type CoachPlan } from '@/lib/coach-training';
import type { Workout } from '@/lib/training';
import { openReppdPath } from '@/lib/web';
import { bookingIdPattern } from '@/lib/bookings';
import { colors, spacing } from '@/theme';

const workspace = '/dashboard/athlete/plans';
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const status = { pending: 'Needs a response', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled' } as const;

function CoachWorkout({ workout, save }: { workout: Workout; save: (text: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(workout.coach_reply);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await save(draft);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Your draft is still here.');
    } finally {
      setSaving(false);
    }
  }
  const metrics = [
    workout.actual_distance_km != null ? `${workout.actual_distance_km} km` : null,
    workout.actual_duration_minutes != null ? `${workout.actual_duration_minutes} min` : null,
    workout.actual_pace,
  ].filter(Boolean).join(' · ');
  return <View style={styles.card}>
    <Text style={styles.title}>{workout.title}</Text>
    <Text style={styles.copy}>Week {workout.week_number} · {days[workout.day_of_week]} {workout.time_of_day} · {workout.status}</Text>
    {metrics ? <Text style={styles.copy}>{metrics}</Text> : null}
    {workout.runner_note ? <Text style={styles.copy}>Runner note: {workout.runner_note}</Text> : null}
    {workout.coach_reply ? <Text style={styles.copy}>Your reply: {workout.coach_reply}</Text> : null}
    {editing ? <>
      <TextInput accessibilityLabel="Reply to runner" multiline maxLength={1000} textAlignVertical="top" style={styles.input}
        placeholder="Reply to runner" placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft} editable={!saving} />
      {workout.coach_reply ? <Text style={styles.copy}>Clear the text and save to remove this reply.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.copy}>{error}</Text> : null}
      <ActionButton title="Save reply" busy={saving} disabled={!draft.trim() && !workout.coach_reply} onPress={() => void submit()} />
      <ActionButton title="Cancel" secondary disabled={saving} onPress={() => setEditing(false)} />
    </> : <ActionButton title={workout.coach_reply ? 'Edit reply' : 'Reply'} secondary onPress={() => {
      setDraft(workout.coach_reply);
      setError('');
      setEditing(true);
    }} />}
  </View>;
}

function CoachCheckIns({ plan, coachId, open }: { plan: CoachPlan; coachId: string; open: (path: string) => void }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getCoachCheckIns>>>();
  const [phase, setPhase] = useState<'loading'|'error'|'ready'>('loading');
  const [past, setPast] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setPhase('loading');
    void getCoachCheckIns(coachId, plan).then(data => {
      if (current) { setData(data); setPhase('ready'); }
    }).catch(() => { if (current) setPhase('error'); });
    return () => { current = false; };
  }, [plan, coachId, retry]);
  if (phase === 'loading') return <ActivityIndicator accessibilityLabel="Loading check-ins" color={colors.ink} />;
  if (phase === 'error' || !data) return <Notice title="Check-ins unavailable" body="Check your connection and try again."
    action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} />;
  async function save(workout: Workout, text: string) {
    setSavedMessage('');
    const saved = await saveCoachWorkoutReply(coachId, plan, workout, text);
    setData(current => {
      if (!current) return current;
      const awaiting = current.awaiting.filter(item => item.id !== saved.id);
      const replied = current.replied.filter(item => item.id !== saved.id);
      (saved.coach_reply ? replied : awaiting).unshift(saved);
      return { awaiting, replied };
    });
    if (saved.coach_reply) setPast(true);
    setSavedMessage(saved.coach_reply ? 'Reply saved.' : 'Reply removed.');
  }
  const card = (workout: Workout) => <CoachWorkout key={workout.id} workout={workout} save={text => save(workout, text)} />;
  return <View style={styles.stack}>
    {savedMessage ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{savedMessage}</Text> : null}
    <Text accessibilityRole="header" style={styles.heading}>Check-ins to reply to</Text>
    {data.awaiting.length ? data.awaiting.map(card) :
      <Notice title="No check-ins awaiting a reply" body="New check-ins from shared workouts will appear here." />}
    {data.replied.length ? <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: past }} onPress={() => setPast(x => !x)} style={styles.card}>
        <Text style={styles.title}>Past replies ({data.replied.length})</Text>
      </Pressable>
      {past && data.replied.map(card)}
    </> : null}
    <ActionButton title="View all check-ins on website" secondary onPress={() => open(workspace + '#check-ins')} />
  </View>;
}

export function CoachTraining({ userId }: { userId: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getCoachTraining>>>();
  const [phase, setPhase] = useState<'loading'|'error'|'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [webError, setWebError] = useState(false);
  useEffect(() => {
    let current = true;
    setPhase('loading');
    void getCoachTraining(userId).then(data => {
      if (current) { setData(data); setPhase('ready'); }
    }).catch(() => { if (current) setPhase('error'); });
    return () => { current = false; };
  }, [userId, retry]);

  function open(path: string) {
    setWebError(false);
    void openReppdPath(path).catch(() => setWebError(true));
  }
  const plan = data?.plans.find(p => p.id === selected);
  return <View style={styles.stack}>
    {plan ? <>
      <ActionButton title="Back to coaching workspace" secondary onPress={() => setSelected(undefined)} />
      <Text accessibilityRole="header" style={styles.heading}>{plan.title}</Text>
      <CoachCheckIns key={plan.id} plan={plan} coachId={userId} open={open} />
      <ActionButton title="Manage this plan on website" secondary onPress={() => open(`${workspace}#plan-${encodeURIComponent(plan.id)}`)} />
    </> : <>
      <Text accessibilityRole="header" style={styles.heading}>Coaching workspace</Text>
      {phase === 'loading' ? <ActivityIndicator accessibilityLabel="Loading coaching workspace" color={colors.ink} /> :
        phase === 'error' || !data ? <Notice title="Coaching workspace unavailable" body="Check your connection and try again."
          action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} /> :
        <>
          <Text accessibilityRole="header" style={styles.heading}>Training requests</Text>
          {!data.requests.length ? <Text style={styles.copy}>No training requests yet.</Text> : data.requests.map(request => <View key={request.id} style={styles.card}>
            <Text style={styles.title}>{request.offer_name}</Text>
            <Text style={styles.copy}>{request.runner_name} · {status[request.status]}{request.duration_weeks ? ` · ${request.duration_weeks} weeks` : ''}</Text>
            {request.runner_note ? <Text style={styles.copy}>{request.runner_note}</Text> : null}
            {request.status === 'accepted' && bookingIdPattern.test(request.id) ?
              <ActionButton title="Open accepted request on website" secondary onPress={() => {
                // Use the exact request, rather than the runner or the latest local draft.
                // The website chooses whether to open a linked draft, plan, or builder.
                open(`${workspace}?request=${encodeURIComponent(request.id)}#plan-builder`);
              }} /> : null}
          </View>)}
          {data.requests.length > 0 && <ActionButton title="Manage requests on website" secondary onPress={() => open(workspace + '#training-requests')} />}
          <Text accessibilityRole="header" style={styles.heading}>Runner plans and templates</Text>
          {!data.plans.length ? <Text style={styles.copy}>No plans yet.</Text> : data.plans.map(item =>
            <Pressable key={item.id} accessibilityRole="button" style={styles.card} onPress={() => {
              if (item.status === 'active') setSelected(item.id);
              else if (item.status === 'draft' && bookingIdPattern.test(item.id))
                open(`${workspace}?draft=${encodeURIComponent(item.id)}#plan-builder`);
              else open(workspace);
            }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.copy}>{item.duration_weeks} weeks · {item.status === 'active' ? 'View check-ins' : item.status === 'draft' ? 'Open draft on website' : 'Template on website'}</Text>
            </Pressable>)}
        </>}
      <ActionButton title="Build or share plans on website" secondary onPress={() => open(workspace)} />
    </>}
    {webError && <Text accessibilityRole="alert" style={styles.copy}>Could not open the website. Try again.</Text>}
  </View>;
}
const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 24, lineHeight: 29, fontWeight: '800' },
  title: { color: colors.ink, fontSize: 19, lineHeight: 24, fontWeight: '800' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  input: { color: colors.ink, borderWidth: 1, borderColor: colors.line, borderRadius: 8, minHeight: 96, fontSize: 16, padding: spacing.sm },
  stack: { gap: spacing.md },
  card: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
});
