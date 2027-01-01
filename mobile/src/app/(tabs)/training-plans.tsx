import { TrainingRequestCancel } from '@/components/training-request-cancel';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice } from '@/components/common';
import { getCurrentMember } from '@/lib/bookings';
import { checkInValues, getApprovedWorkouts, getRunnerTraining, saveWorkoutCheckIn, type ApprovedWeek, type CheckIn, type RunnerPlan, type RunnerRequest, type Workout } from '@/lib/training';
import { hasSupabaseConfig } from '@/lib/supabase';
import { CoachTraining } from '@/components/coach-training';
import { useAuth } from '@/providers/auth';
import { colors, spacing } from '@/theme';

import { workoutDays as days, workoutWeekExport } from '@/lib/workout-export';
import { saveWorkoutExport } from '@/lib/save-workout-export';
const labels = { planned:'Not checked in', completed:'Completed', modified:'Modified', missed:'Missed' } as const;
const requests = { pending:'Awaiting coach response', accepted:'Accepted', declined:'Declined', cancelled:'Cancelled' } as const;

function CheckInForm({ workout, onSaved }: { workout: Workout; onSaved: (next: Workout) => void }) {
  const [status, setStatus] = useState<CheckIn>(workout.status === 'planned' ? 'completed' : workout.status);
  const [note, setNote] = useState(workout.runner_note || '');
  const [distance, setDistance] = useState(workout.actual_distance_km?.toString() ?? '');
  const [duration, setDuration] = useState(workout.actual_duration_minutes?.toString() ?? '');
  const [pace, setPace] = useState(workout.actual_pace || '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; error: boolean }>();
  return <View style={styles.stack}>
    <Text style={styles.title}>Check in</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Workout status" style={styles.options}>
      {(['completed','modified','missed'] as const).map(option => <Pressable key={option} accessibilityRole="radio"
        accessibilityState={{ checked: status === option, disabled: busy }} disabled={busy} onPress={() => setStatus(option)}
        style={[styles.option,status === option && styles.selected]}>
        <Text style={[styles.copy,status === option && styles.selectedText]}>{labels[option]}</Text>
      </Pressable>)}
    </View>
    <Text style={styles.copy}>Note for your coach</Text>
    <TextInput accessibilityLabel="Note for your coach" multiline value={note} maxLength={1000}
      editable={!busy} onChangeText={setNote} placeholder="How did it feel?" placeholderTextColor={colors.muted} style={styles.input} />
    <Text style={styles.copy}>Distance (km)</Text>
    <TextInput accessibilityLabel="Distance (km)" value={distance} onChangeText={setDistance}
      keyboardType="decimal-pad" placeholder="e.g. 8.5" placeholderTextColor={colors.muted} editable={!busy} style={styles.metricInput} />
    <Text style={styles.copy}>Duration (minutes)</Text>
    <TextInput accessibilityLabel="Duration (minutes)" value={duration} onChangeText={setDuration}
      keyboardType="number-pad" placeholder="e.g. 42" placeholderTextColor={colors.muted} editable={!busy} style={styles.metricInput} />
    <Text style={styles.copy}>Average pace</Text>
    <TextInput accessibilityLabel="Average pace" value={pace} onChangeText={setPace} maxLength={30}
      autoCorrect={false} placeholder="e.g. 4:30/km" placeholderTextColor={colors.muted} editable={!busy} style={styles.metricInput} />
    <ActionButton title="Save workout check-in" busy={busy} onPress={() => {
      let values: ReturnType<typeof checkInValues>;
      try { values = checkInValues(status, note, { distance, duration, pace }); }
      catch (cause) {
        setResult({ text: cause instanceof Error ? cause.message : 'Check your workout details.', error: true });
        return;
      }
      setBusy(true);
      setResult(undefined);
      void saveWorkoutCheckIn(workout, values).then(updated => {
        onSaved(updated);
        setResult({ text: 'Workout check-in saved.', error: false });
      }).catch(() => setResult({ text: 'Could not save. Your note is still here. Please try again.', error: true })).finally(() => setBusy(false));
    }} />
    {result && <Text accessibilityLiveRegion="polite" accessibilityRole={result.error ? 'alert' : undefined}
      style={result.error ? styles.error : styles.complete}>{result.text}</Text>}
  </View>;
}

function WeekExport({ planTitle, week }: { planTitle: string; week: ApprovedWeek }) {
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  return <View style={styles.stack}>
    <ActionButton title="Download week (.txt)" secondary busy={busy} onPress={() => {
      if (saving.current) return;
      const file = workoutWeekExport(planTitle, week);
      if (!file) return;
      saving.current = true;
      setBusy(true);
      setError(false);
      void saveWorkoutExport(file).catch(() => setError(true)).finally(() => {
        saving.current = false;
        setBusy(false);
      });
    }} />
    {Platform.OS === 'ios' ? <Text style={styles.copy}>Choose Save to Files to keep a copy offline.</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>Could not open the download. Please try again.</Text> : null}
  </View>;
}

function PlanWorkouts({ plan, returnToTop }: { plan: RunnerPlan; returnToTop: () => void }) {
  const [weeks, setWeeks] = useState<ApprovedWeek[]>([]);
  const [week, setWeek] = useState<number | null>(null);
  const [openWorkout, setOpenWorkout] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  const [phase, setPhase] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let current = true;
    setPhase('loading');
    void getApprovedWorkouts(plan).then(data => {
      if (!current) return;
      setWeeks(data);
      setWeek(previous => data.some(w => w.number === previous) ? previous :
        (data.find(w => w.workouts.some(s => s.status === 'planned')) ?? data.at(-1))?.number ?? null);
      setPhase('loaded');
    }).catch(() => { if (current) setPhase('error'); });
    return () => { current = false; };
  }, [plan, retry]));

  if (phase === 'loading') return <ActivityIndicator accessibilityLabel="Loading workouts" color={colors.ink} />;
  if (phase === 'error') return <Notice title="Workouts unavailable" body="Check your connection and try again."
    action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} />;
  if (!weeks.length) return <Notice title="No approved weeks yet" body="Your workouts will appear here when your coach shares them." />;
  const shown = weeks.find(w => w.number === week) ?? weeks[0];
  const shared = weeks.flatMap(w => w.workouts);
  const next = shared.find(workout => workout.status === 'planned');
  const replies = shared.filter(workout => workout.coach_reply?.trim()).reverse();
  const pinnedWorkout = pinned ? shown.workouts.find(workout => workout.id === openWorkout) : undefined;
  function jump(workout: Workout) {
    setWeek(workout.week_number);
    setPinned(true);
    setOpenWorkout(workout.id);
    requestAnimationFrame(returnToTop);
  }
  function details(workout: Workout) {
    return <>
      {workout.details ? <Text style={styles.copy}>{workout.details}</Text> : null}
      {workout.coach_reply ? <Notice title="Coach reply" body={workout.coach_reply} /> : null}
      <CheckInForm key={workout.id} workout={workout} onSaved={updated => setWeeks(items =>
        items.map(w => ({ ...w, workouts: w.workouts.map(s => s.id === updated.id ? updated : s) })))} />
    </>;
  }
  return <View style={styles.stack}>
    {plan.coach_notes ? <Notice title="Coach note" body={plan.coach_notes} /> : null}
    {next ? <View style={styles.stack}>
      <ActionButton title="Go to next workout" onPress={() => jump(next)} />
      <Text style={styles.copy}>{next.title} · Week {next.week_number} · {days[next.day_of_week]} {next.time_of_day}</Text>
    </View> : null}
    {pinnedWorkout ? <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{pinnedWorkout.title}</Text>
      <Text style={styles.copy}>Week {shown.number} · {days[pinnedWorkout.day_of_week]} {pinnedWorkout.time_of_day}</Text>
      {details(pinnedWorkout)}
      <ActionButton title="Close workout" secondary onPress={() => { setOpenWorkout(null); setPinned(false); }} />
    </View> : null}
    {replies.length ? <View style={styles.stack}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showReplies }}
        style={styles.card} onPress={() => setShowReplies(open => !open)}>
        <Text style={styles.title}>Coach replies ({replies.length})</Text>
      </Pressable>
      {showReplies && replies.map(workout => <View style={styles.card} key={workout.id}>
        <Text style={styles.title}>{workout.title} · Week {workout.week_number}</Text>
        <Text style={styles.copy}>{workout.coach_reply}</Text>
        <ActionButton title={`Open workout: ${workout.title}`} secondary onPress={() => {
          setShowReplies(false);
          jump(workout);
        }} />
      </View>)}
    </View> : null}
    <Text accessibilityRole="header" style={styles.section}>Approved weeks</Text>
    <View style={styles.options}>
      {weeks.map(w => <Pressable key={w.number} accessibilityRole="button" accessibilityState={{ selected: w.number === shown.number }}
        style={[styles.option, w.number === shown.number && styles.selected]} onPress={() => { if (w.number !== shown.number) { setWeek(w.number); setOpenWorkout(null); setPinned(false); } }}>
        <Text style={[styles.copy, w.number === shown.number && styles.selectedText]}>Week {w.number}</Text>
      </Pressable>)}
    </View>
    {shown.workouts.length ? <WeekExport key={shown.number} planTitle={plan.title} week={shown} /> :
      <Text style={styles.copy}>No workouts in this week.</Text>}
    {shown.workouts.map(workout => {
      const open = openWorkout === workout.id && !pinned;
      return <View key={workout.id} style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.workoutTitle}
          onPress={() => { setPinned(false); setOpenWorkout(open ? null : workout.id); }}>
          <Text style={styles.copy}>{days[workout.day_of_week]} · {workout.time_of_day}</Text>
          <Text style={styles.title}>{workout.title}</Text>
          <Text style={styles.copy}>{labels[workout.status]}</Text>
        </Pressable>
        {open && details(workout)}
      </View>;
    })}
  </View>;
}

function RunnerTraining({ userId, returnToTop }: { userId: string; returnToTop: () => void }) {
  const router = useRouter();
  const [planList, setPlans] = useState<RunnerPlan[]>([]);
  const [requestList, setRequests] = useState<RunnerRequest[]>([]);
  const [planId, setPlanId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'loading' | 'loaded' | 'error' | 'coach'>('loading');
  const [retry, setRetry] = useState(0);
  useFocusEffect(useCallback(() => {
    let current = true;
    setPhase('loading');
    void (async () => {
      const member = await getCurrentMember(userId);
      if (!current) return;
      if (member.error || !member.data) throw new Error('Account not found.');
      if (member.data.role === 'athlete') { setPhase('coach'); return; }
      if (member.data.role !== 'runner') throw new Error('Training not available for this account.');
      const data = await getRunnerTraining(userId);
      if (!current) return;
      setPlans(data.plans);
      setRequests(data.requests);
      setPlanId(selected => data.plans.some(plan => plan.id === selected) ? selected : null);
      setPhase('loaded');
    })().catch(() => { if (current) setPhase('error'); });
    return () => { current = false; };
  }, [userId, retry]));
  const plan = planList.find(p => p.id === planId);
  if (phase === 'loading') return <ActivityIndicator accessibilityLabel="Loading training plans" color={colors.ink} />;
  if (phase === 'error') return <Notice title="Training plans unavailable" body="Check your connection and try again."
    action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} />;
  if (phase === 'coach') return <CoachTraining key={userId} userId={userId} />;
  if (plan) return <View style={styles.stack}>
    <ActionButton title="Back to plans" secondary onPress={() => setPlanId(null)} />
    <Text accessibilityRole="header" style={styles.section}>{plan.title}</Text>
    <PlanWorkouts key={plan.id} plan={plan} returnToTop={returnToTop} />
  </View>;
  return <View style={styles.stack}>
    {planList.length === 0 ? <Notice title="No training plan yet" body="When a coach shares a plan, you’ll see it here."
      action={<ActionButton title="Browse athletes" onPress={() => router.push('/')} />} /> :
      planList.map(p => <Pressable key={p.id} accessibilityRole="button" onPress={() => setPlanId(p.id)} style={styles.card}>
        <Text style={styles.title}>{p.title}</Text><Text style={styles.copy}>{p.duration_weeks} {p.duration_weeks === 1 ? 'week' : 'weeks'} · Open plan</Text>
      </Pressable>)}
    {requestList.length > 0 && <>
      <Text accessibilityRole="header" style={styles.section}>Training requests</Text>
      {requestList.map(r => <View key={r.id} style={styles.card}>
        <Text style={styles.title}>{r.offer_name}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.copy}>{r.athlete_name} · {requests[r.status] ?? 'Status unavailable'}</Text>
        {r.status === 'pending' ? <TrainingRequestCancel id={r.id} onRefresh={async () => {
          const fresh = await getRunnerTraining(userId);
          setRequests(fresh.requests);
        }}
          onCancelled={() => setRequests(rows => rows.map(row => row.id === r.id ? { ...row, status: 'cancelled' } : row))} /> : null}
      </View>)}
    </>}
  </View>;
}

export default function TrainingPlansScreen() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const scroll = useRef<ScrollView>(null);
  return <AppScreen scrollRef={scroll}>
    <Text accessibilityRole="header" style={styles.heading}>Training Plans</Text>
    {loading ? <ActivityIndicator accessibilityLabel="Loading account" color={colors.ink} /> :
      !hasSupabaseConfig ? <Notice title="Training plans unavailable" body="This version isn’t connected to REPPD yet." /> :
      user ? <RunnerTraining key={user.id} userId={user.id} returnToTop={() => scroll.current?.scrollTo({ y: 0, animated: false })} /> :
      <Notice title="Sign in to view your plans" body="See approved workouts and check in with your coach."
        action={<ActionButton title="Log in" onPress={() => router.push({ pathname: '/login', params: { returnTab: 'training-plans' } })} />} />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: { color: colors.ink, fontSize: 39, lineHeight: 43, fontWeight: '900', letterSpacing: -1.4 },
  title: { color: colors.ink, fontSize: 20, lineHeight: 25, fontWeight: '800' },
  section: { color: colors.ink, fontSize: 25, lineHeight: 30, fontWeight: '800' },
  copy: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  complete: { color: colors.accent, fontSize: 14, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
  stack: { gap: spacing.md },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: { minHeight: 44, justifyContent:'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
  selected: { backgroundColor: colors.ink, borderColor: colors.ink },
  selectedText: { color: colors.paper, fontWeight: '800' },
  card: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  workoutTitle: { gap: spacing.xs, minHeight: 44 },
  metricInput: { color: colors.ink, backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1,
    borderRadius: 8, minHeight: 46, paddingHorizontal: spacing.sm, fontSize: 16 },
  input: { color: colors.ink, backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1, borderRadius: 8,
    minHeight: 90, padding: spacing.sm, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
});
