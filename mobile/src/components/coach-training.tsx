import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton, Notice } from '@/components/common';
import { CoachRequestResponse } from '@/components/coach-request-response';
import { nativeCoachRequestResponse, validReview, type ReviewRequest, type RequestStatus } from '@/lib/coach-request-response';
import { CoachRequestDraft } from '@/components/coach-request-draft';
import { nativeRequestDraft, validRequest } from '@/lib/coach-request-draft';
import { CoachWeekView } from '@/components/coach-week-view';
import { getCoachCheckIns, getCoachInbox, getCoachTraining, nativeCoachNotes, getCoachNote, saveCoachNote, saveCoachWorkoutReply, type CoachPlan, type CoachRequest, type CoachInboxSection } from '@/lib/coach-training';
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

function GeneralCoachNote({plan, coachId}: {plan: CoachPlan; coachId: string}) {
  const [note, setNote] = useState<string>();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    let current = true;
    setNote(undefined);
    setError('');
    setMessage('');
    setBlocked(false);
    setEditing(false);
    setConfirmReload(false);
    void getCoachNote(coachId,plan).then(value => {
      if (current) {setNote(value); setDraft(value);}
    }).catch(() => {
      if (current) setError('Could not load the latest coaching note.');
    });
    return () => {current = false;};
  }, [coachId,plan,retry]);
  async function save() {
    if (saving.current || blocked || note === undefined || draft.trim() === note) return;
    saving.current = true;
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await saveCoachNote(coachId,plan,note,draft);
      setNote(result); setDraft(result); setEditing(false);
      setMessage(result ? 'Coach note saved.' : 'Coach note removed.');
    } catch {
      setBlocked(true);
      setError('Could not confirm the note was saved. Your draft is still here. Reload the latest note before saving again.');
    } finally {saving.current = false; setBusy(false);}
  }
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>General coach note</Text>
    <Text style={styles.copy}>The runner can read this note on their active plan. Saving does not email them.</Text>
    {note === undefined ? (error ? <>
      <Text accessibilityRole="alert" style={styles.copy}>{error}</Text>
      <ActionButton title="Retry coach note" secondary onPress={() => setRetry(n => n+1)} />
    </> : <ActivityIndicator accessibilityLabel="Loading coach note" color={colors.ink} />) : editing ? <>
      <TextInput accessibilityLabel="General coach note" multiline maxLength={2000} textAlignVertical="top" style={styles.input}
        value={draft} onChangeText={setDraft} editable={!busy} />
      {note ? <Text style={styles.copy}>Clear the text and save to remove the note.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={styles.copy}>{error}</Text> : null}
      <ActionButton title="Save coach note" busy={busy} disabled={blocked || draft.trim() === note} onPress={() => void save()} />
      {blocked ? <>
        <ActionButton title="Reload latest coach note" secondary disabled={busy} onPress={() => setConfirmReload(true)} />
        {confirmReload ? <Notice title="Discard unsaved note?" body="Reloading replaces your local text with the latest saved note."
          action={<>
            <ActionButton title="Keep editing note" secondary onPress={() => setConfirmReload(false)} />
            <ActionButton title="Discard note and reload" onPress={() => setRetry(n => n+1)} />
          </>} /> : null}
      </> : <ActionButton title="Cancel note edit" secondary disabled={busy} onPress={() => {setDraft(note); setEditing(false); setError('');}} />}
    </> : <>
      <Text style={styles.copy}>{note || 'No general note yet.'}</Text>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{message}</Text> : null}
      <ActionButton title={note ? 'Edit coach note' : 'Add coach note'} secondary onPress={() => {setDraft(note); setMessage(''); setEditing(true);}} />
    </>}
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


function CoachInbox({ coachId, plans, requests, onPlan, open }: {
  coachId: string; plans: CoachPlan[]; requests: CoachRequest[];
  onPlan: (id: string) => void; open: (path: string) => void;
}) {
  const [sections, setSections] = useState<CoachInboxSection[]>();
  const [retryingFailed, setRetryingFailed] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [savedMessage, setSavedMessage] = useState('');
  useEffect(() => {
    let current = true;
    setSections(undefined); setError(false); setSavedMessage('');
    void getCoachInbox(coachId, plans).then(next => { if (current) setSections(next); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [coachId, plans, retry]);
  const refresh = () => setRetry(n => n + 1);
  if (error) return <Notice title="Check-ins unavailable" body="Check your connection and try again."
    action={<ActionButton title="Try again" secondary onPress={refresh} />} />;
  if (!sections) return <ActivityIndicator accessibilityLabel="Loading coach inbox" color={colors.ink} />;
  const count = sections.reduce((n, section) => n + section.awaiting.length, 0);
  const incomplete = sections.some(section => section.failed);
  async function retryFailed() {
    if (retryingFailed || !sections) return;
    setRetryingFailed(true);
    try {
      const next = await getCoachInbox(coachId, sections.filter(section => section.failed).map(section => section.plan));
      const byPlan = new Map(next.map(section => [section.plan.id, section]));
      // Leave loaded cards mounted: a retry for another runner must not
      // destroy a reply draft the coach is currently editing.
      setSections(previous => previous?.map(section => section.failed ? byPlan.get(section.plan.id) ?? section : section));
    } finally { setRetryingFailed(false); }
  }
  async function save(plan: CoachPlan, workout: Workout, text: string) {
    setSavedMessage('');
    const saved = await saveCoachWorkoutReply(coachId, plan, workout, text);
    setSections(previous => previous?.map(section => section.plan.id === plan.id
      ? { ...section, awaiting: section.awaiting.filter(item => item.id !== saved.id) } : section));
    setSavedMessage('Reply saved. View it in the plan’s past replies.');
  }
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={styles.heading}>Check-ins to reply to{count ? ` (${count})` : ''}</Text>
    {savedMessage ? <Text accessibilityLiveRegion="polite" style={styles.copy}>{savedMessage}</Text> : null}
    {incomplete ? <Notice title="Some check-ins could not be loaded" body="The loaded plans are shown below. Retry to check the rest."
      action={<ActionButton title="Retry check-ins" secondary busy={retryingFailed} onPress={() => void retryFailed()} />} /> : null}
    {!count && !incomplete ? <Notice title="You’re caught up" body="New check-ins from shared workouts will appear here." /> : null}
    {sections.filter(section => section.awaiting.length).map(({ plan, awaiting }) => {
      const request = requests.find(item => item.id === plan.request_id && item.athlete_id === coachId);
      return <View key={plan.id} style={styles.stack}>
        <Text accessibilityRole="header" style={styles.title}>{plan.title}</Text>
        {request?.runner_name ? <Text style={styles.copy}>{request.runner_name}</Text> : null}
        {awaiting.map(workout => <CoachWorkout key={workout.id} workout={workout} save={text => save(plan, workout, text)} />)}
        <ActionButton title="View plan and past replies" secondary onPress={() => onPlan(plan.id)} />
      </View>;
    })}
    {plans.length >= 50 ? <Text style={styles.copy}>Showing the latest 50 plans in your workspace. View older plans on the website.</Text> : null}
    <ActionButton title="View all check-ins on website" secondary onPress={() => open(workspace + '#check-ins')} />
  </View>;
}

export function CoachTraining({ userId }: { userId: string }) {
  const router = useRouter();
  const [data, setData] = useState<Awaited<ReturnType<typeof getCoachTraining>>>();
  const [phase, setPhase] = useState<'loading'|'error'|'ready'>('loading');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [schedule, setSchedule] = useState<string>();
  const [inbox, setInbox] = useState(false);
  const [webError, setWebError] = useState(false);
  function updateRequestStatus(review:ReviewRequest,next:RequestStatus) {
    setData(previous=>previous?{...previous,requests:previous.requests.map(r=>r.athlete_id===userId && r.id===review.id && r.runner_id===review.runnerId && r.offer_name===review.offerName && r.duration_weeks===review.requestedWeeks && r.price_pence===review.pricePence && r.status==='pending'?{...r,status:next}:r)}:previous);
  }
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
  const plan = data?.plans.find(p => p.id === selected && p.coach_id === userId);
  const savedPlan = data?.plans.find(p => p.id === schedule && p.coach_id === userId && bookingIdPattern.test(p.id));
  const showingSchedule = !!savedPlan && phase === 'ready';
  function openSavedEditor(item: CoachPlan) {
    if (item.status === 'draft') open(`${workspace}?draft=${encodeURIComponent(item.id)}#plan-builder`);
    else if (item.status === 'active') open(`${workspace}#plan-${encodeURIComponent(item.id)}`);
    else open(workspace);
  }
  return <View style={styles.stack}>
    {showingSchedule && savedPlan ? <CoachWeekView key={savedPlan.id} coachId={userId} plan={savedPlan}
      onBack={() => setSchedule(undefined)} openEditor={() => openSavedEditor(savedPlan)} /> : null}
    {/* Keep the selected plan mounted while its read-only schedule is open.
        Returning should restore reply drafts, errors and expanded past replies. */}
    {plan ? <View style={showingSchedule ? styles.hidden : styles.stack}
      accessibilityElementsHidden={showingSchedule}
      importantForAccessibility={showingSchedule ? 'no-hide-descendants' : 'auto'}>
      <ActionButton title="Back to coaching workspace" secondary onPress={() => setSelected(undefined)} />
      <Text accessibilityRole="header" style={styles.heading}>{plan.title}</Text>
      <ActionButton title="View saved workouts" secondary onPress={() => setSchedule(plan.id)} />
      {nativeCoachNotes && plan.status === 'active' && plan.runner_id ? <GeneralCoachNote key={userId + ':' + plan.id} plan={plan} coachId={userId} /> : null}
      <CoachCheckIns key={userId + ':' + plan.id} plan={plan} coachId={userId} open={open} />
      <ActionButton title="Manage this plan on website" secondary onPress={() => open(`${workspace}#plan-${encodeURIComponent(plan.id)}`)} />
    </View> : showingSchedule ? null : inbox && phase === 'ready' && data ? <>
      <ActionButton title="Back to coaching workspace" secondary onPress={() => setInbox(false)} />
      <CoachInbox key={userId} coachId={userId} plans={data.plans} requests={data.requests}
        onPlan={id => { setInbox(false); setSelected(id); }} open={open} />
    </> : <>
      <Text accessibilityRole="header" style={styles.heading}>Coaching workspace</Text>
      {phase === 'loading' ? <ActivityIndicator accessibilityLabel="Loading coaching workspace" color={colors.ink} /> :
        phase === 'error' || !data ? <Notice title="Coaching workspace unavailable" body="Check your connection and try again."
          action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} /> :
        <>
          {data.plans.some(item => item.coach_id === userId && item.status === 'active' && item.runner_id) ?
            <ActionButton title="Open coach check-in inbox" onPress={() => setInbox(true)} /> : null}
          <Text accessibilityRole="header" style={styles.heading}>Training requests</Text>
          {!data.requests.length ? <Text style={styles.copy}>No training requests yet.</Text> : data.requests.map(request => {
            const review = {id:request.id,runnerId:request.runner_id,offerName:request.offer_name,requestedWeeks:request.duration_weeks,pricePence:request.price_pence} as ReviewRequest;
            return <View key={request.id} style={styles.card}>
            <Text style={styles.title}>{request.offer_name}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.copy}>{request.runner_name} · {status[request.status]}{request.duration_weeks ? ` · ${request.duration_weeks} weeks` : ''}</Text>
            {request.runner_note ? <Text style={styles.copy}>{request.runner_note}</Text> : null}
            {nativeCoachRequestResponse && request.athlete_id===userId && request.status==='pending' && validReview(review,userId) ?
              <CoachRequestResponse key={userId+':'+review.id+':'+review.runnerId+':'+review.offerName+':'+review.requestedWeeks+':'+review.pricePence}
                coachId={userId} request={review} onStatus={next=>updateRequestStatus(review,next)}/> : null}
            {nativeRequestDraft && request.status === 'accepted' && request.runner_id &&
              validRequest({id:request.id,runnerId:request.runner_id,offerName:request.offer_name,requestedWeeks:request.duration_weeks},userId) ?
              <CoachRequestDraft key={userId+':'+request.id+':'+request.runner_id+':'+request.offer_name+':'+request.duration_weeks}
                coachId={userId} request={{id:request.id,runnerId:request.runner_id,offerName:request.offer_name,requestedWeeks:request.duration_weeks}}
                openDraft={id=>router.push({pathname:'/coach/draft/[id]',params:{id}})}
                openWebsite={()=>open(`${workspace}?request=${encodeURIComponent(request.id)}#plan-builder`)} /> : null}
            {request.status === 'accepted' && bookingIdPattern.test(request.id) ?
              <ActionButton title="Open accepted request on website" secondary onPress={() => {
                // Use the exact request, rather than the runner or the latest local draft.
                // The website chooses whether to open a linked draft, plan, or builder.
                open(`${workspace}?request=${encodeURIComponent(request.id)}#plan-builder`);
              }} /> : null}
          </View>;})}
          {data.requests.length > 0 && <ActionButton title="Manage requests on website" secondary onPress={() => open(workspace + '#training-requests')} />}
          <Text accessibilityRole="header" style={styles.heading}>Runner plans and templates</Text>
          {!data.plans.length ? <Text style={styles.copy}>No plans yet.</Text> : data.plans.map(item =>
            <View key={item.id} style={styles.card}><Pressable accessibilityRole="button" onPress={() => {
              if (item.status === 'active') setSelected(item.id);
              else if (item.status === 'draft' && bookingIdPattern.test(item.id))
                open(`${workspace}?draft=${encodeURIComponent(item.id)}#plan-builder`);
              else open(workspace);
            }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.copy}>{item.duration_weeks} weeks · {item.status === 'active' ? 'View check-ins' : item.status === 'draft' ? 'Open draft on website' : 'Template on website'}</Text>
            </Pressable>
            {item.status === 'draft' && bookingIdPattern.test(item.id) && <ActionButton title={`Edit draft in app: ${item.title}`} onPress={() => router.push({pathname:'/coach/draft/[id]',params:{id:item.id}})} />}
            {item.status !== 'active' && bookingIdPattern.test(item.id) && <ActionButton title={`View saved workouts: ${item.title}`} secondary onPress={() => setSchedule(item.id)} />}
            </View>)}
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
  hidden: { display: 'none' },
  card: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
});
