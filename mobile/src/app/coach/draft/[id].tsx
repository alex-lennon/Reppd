import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, AppScreen, Notice } from '@/components/common';
import { copyDraftWeek, getDraftSnapshot, getDraftTemplateCopy, listDraftTemplates, templateCopyTitle, type DraftTemplate, type DraftTemplateCopy, saveDraftSnapshot, validateDraftEdits, type DraftEdits, type DraftSnapshot, type DraftWorkout } from '@/lib/coach-draft';
import { bookingIdPattern } from '@/lib/bookings';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { openReppdPath } from '@/lib/web';
import { colors, spacing } from '@/theme';
import { workoutDays } from '@/lib/workout-export';

export default function DraftScreen() {
  const { id } = useLocalSearchParams<{id: string}>();
  const { user, loading } = useAuth();
  const router = useRouter();
  const back = () => router.canGoBack() ? router.back() : router.replace('/training-plans');
  if (loading) return <AppScreen><Notice title="Loading draft" body="Checking your account…" /></AppScreen>;
  if (!user || typeof id !== 'string' || !bookingIdPattern.test(id)) return <AppScreen>
    <Notice title="Draft unavailable" body="Open a draft from your signed-in coaching workspace." />
    <ActionButton title="Back to training plans" secondary onPress={back} />
  </AppScreen>;
  return <DraftEditor key={user.id + ':' + id} coachId={user.id} id={id} back={back} />;
}

function DraftEditor({ coachId, id, back }: { coachId: string; id: string; back: () => void }) {
  const [snapshot, setSnapshot] = useState<DraftSnapshot>();
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');
  const [date, setDate] = useState('');
  const [support, setSupport] = useState('');
  const [workouts, setWorkouts] = useState<DraftWorkout[]>([]);
  const [week, setWeek] = useState(1);
  const [jumpTarget, setJumpTarget] = useState('');
  const [copyTarget, setCopyTarget] = useState('');
  const [copyNotice, setCopyNotice] = useState('');
  const [templateList, setTemplateList] = useState<DraftTemplate[]>();
  const [templateReview, setTemplateReview] = useState<DraftTemplateCopy>();
  const [templateError, setTemplateError] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [problem, setProblem] = useState('');
  const [saveError, setSaveError] = useState('');
  const [webError, setWebError] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState<'back' | 'reload'>();
  const saving = useRef(false);
  useEffect(() => {
    let current = true;
    setSnapshot(undefined);
    setProblem('');
    setSaveError('');
    setBlocked(false);
    setSaved(false);
    setWeek(1);
    setJumpTarget('');
    setCopyTarget('');
    setCopyNotice('');
    setTemplatesOpen(false);
    setTemplateList(undefined);
    setTemplateReview(undefined);
    setTemplateError('');
    void getDraftSnapshot(supabase, coachId, id).then(value => {
      if (!current) return;
      setTitle(value.plan.title);
      setDuration(String(value.plan.duration_weeks));
      setDate(value.plan.starts_on);
      setSupport(String(value.plan.support_days));
      setWorkouts(value.workouts);
      setSnapshot(value);
    }).catch(error => { if (current) setProblem(error instanceof Error ? error.message : 'Could not load this draft.'); });
    return () => { current = false; };
  }, [coachId, id, retry]);

  const whole = (v: string) => /^\d{1,3}$/.test(v) ? Number(v) : Number.NaN;
  const weeks = whole(duration);
  // Don't hide existing later workouts when a coach shortens a plan. They
  // must explicitly remove those workouts or restore the original duration.
  const visibleWeeks = Math.max(Number.isInteger(weeks) && weeks >= 1 && weeks <= 52 ? weeks : snapshot?.plan.duration_weeks ?? 1,
    ...workouts.map(w => w.week_number));
  useEffect(() => setWeek(n => Math.min(n, visibleWeeks)), [visibleWeeks]);
  const jump = whole(jumpTarget);
  const canJump = Number.isInteger(jump) && jump >= 1 && jump <= visibleWeeks && jump !== week;
  function jumpToWeek() {
    if (busy || !canJump) return;
    Keyboard.dismiss();
    setWeek(jump);
    setJumpTarget('');
    setCopyTarget('');
    setCopyNotice('');
  }
  const target = whole(copyTarget);
  const canCopy = copyDraftWeek(workouts, weeks, week, target) !== null;
  function copyWeek() {
    if (busy || blocked || !canCopy) return;
    setWorkouts(previous => copyDraftWeek(previous, weeks, week, target) ?? previous);
    setCopyNotice('Copied week ' + week + ' to week ' + target + '. Save private draft to keep these changes.');
    setCopyTarget('');
    setWeek(target);
  }
  const edits: DraftEdits = {title, duration_weeks: weeks, starts_on: date, support_days: whole(support), workouts};
  const dirty = !!snapshot && (title !== snapshot.plan.title || duration !== String(snapshot.plan.duration_weeks) ||
    date !== snapshot.plan.starts_on || support !== String(snapshot.plan.support_days) ||
    JSON.stringify(workouts) !== JSON.stringify(snapshot.workouts));

  const web = () => {
    setWebError(false);
    void openReppdPath('/dashboard/athlete/plans?draft=' + encodeURIComponent(id) + '#plan-builder').catch(() => setWebError(true));
  };
  function add(day: number, time: 'AM' | 'PM') {
    setWorkouts(previous => [...previous, {week_number:week, day_of_week:day, time_of_day:time, title:'', details:''}]);
  }
  function update(day: number, time: 'AM' | 'PM', key: 'title' | 'details', value: string) {
    setWorkouts(previous => previous.map(w => w.week_number === week && w.day_of_week === day && w.time_of_day === time ? {...w,[key]:value} : w));
  }
  function remove(day: number, time: 'AM' | 'PM') {
    setWorkouts(previous => previous.filter(w => !(w.week_number === week && w.day_of_week === day && w.time_of_day === time)));
  }
  function closeTemplates() {
    setTemplatesOpen(false);
    setTemplateReview(undefined);
    setTemplateList(undefined);
    setTemplateError('');
  }
  async function loadTemplates() {
    if (busy || blocked) return;
    setTemplatesOpen(true);
    setTemplateReview(undefined);
    setTemplateError('');
    setTemplateList(undefined);
    setBusy(true);
    try {
      setTemplateList(await listDraftTemplates(supabase, coachId));
    } catch {
      setTemplateError('Could not load reusable templates. Your draft has not changed.');
    } finally { setBusy(false); }
  }
  async function reviewTemplate(t: DraftTemplate) {
    if (busy || blocked) return;
    setTemplateReview(undefined);
    setTemplateError('');
    setBusy(true);
    try {
      setTemplateReview(await getDraftTemplateCopy(supabase, coachId, t.id));
    } catch {
      setTemplateError('Could not load every workout for this template. Your draft has not changed.');
    } finally { setBusy(false); }
  }
  function replaceWithTemplate() {
    if (busy || blocked || !templateReview) return;
    setTitle(templateCopyTitle(templateReview.template.title));
    setDuration(String(templateReview.template.duration_weeks));
    setWorkouts(templateReview.workouts);
    setWeek(1);
    setJumpTarget('');
    setCopyTarget('');
    setCopyNotice('');
    setSaveError('');
    closeTemplates();
  }
  async function save() {
    if (!snapshot || saving.current || blocked || saved || templatesOpen || busy) return;
    const invalid = validateDraftEdits(edits);
    if (invalid) { setSaveError(invalid); return; }
    saving.current = true;
    setBusy(true);
    setSaveError('');
    try {
      await saveDraftSnapshot(supabase, coachId, snapshot, edits);
      setSaved(true);
    } catch (error) {
      setBlocked(true);
      setSaveError(error instanceof Error ? error.message : 'Could not confirm the save. Your edits are still here.');
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }
  return <AppScreen>
    <ActionButton title="Back to coaching workspace" secondary disabled={busy} onPress={() => dirty && !saved ? setDiscard('back') : back()} />
    {discard === 'back' ? <Notice title="Discard unsaved edits?" body="You have changes in this editor. They will be lost if you leave or reload the saved draft."
      action={<>
        <ActionButton title="Keep editing" secondary onPress={() => setDiscard(undefined)} />
        <ActionButton title="Discard changes" onPress={() => {
          setDiscard(undefined);
          back();
        }} />
      </>} /> : null}
    <Text accessibilityRole="header" style={styles.heading}>Edit runner draft</Text>
    <Text style={styles.copy}>Private until week one is approved on the website. Saving here never emails the runner.</Text>
    {problem ? <Notice title="Draft unavailable" body={problem} action={<ActionButton title="Try again" secondary onPress={() => setRetry(n => n+1)} />} />
      : !snapshot ? <Notice title="Loading draft" body="Loading every saved workout…" />
      : saved ? <Notice title="Draft saved" body="Your changes are saved. No week was shared or emailed."
        action={<ActionButton title="Return to coaching workspace" onPress={back} />} />
      : <>
        <Text style={styles.label}>Plan name</Text>
        <TextInput accessibilityLabel="Plan name" value={title} onChangeText={setTitle} maxLength={120} style={styles.input} editable={!busy} />
        <Text style={styles.label}>Duration (weeks)</Text>
        <TextInput accessibilityLabel="Duration (weeks)" value={duration} onChangeText={setDuration} keyboardType="number-pad" maxLength={2} style={styles.input} editable={!busy} />
        <Text style={styles.label}>Start date (Monday, YYYY-MM-DD)</Text>
        <TextInput accessibilityLabel="Start date" value={date} onChangeText={setDate} maxLength={10} style={styles.input} editable={!busy} />
        <Text style={styles.label}>Support days</Text>
        <TextInput accessibilityLabel="Support days" value={support} onChangeText={setSupport} keyboardType="number-pad" maxLength={3} style={styles.input} editable={!busy} />
        <View style={styles.card}>
          <Text style={styles.label}>Use a saved template</Text>
          {!templatesOpen ? <ActionButton title="Choose reusable template" secondary disabled={busy || blocked} onPress={() => void loadTemplates()} /> : <>
            {templateError ? <Text accessibilityRole="alert" style={styles.copy}>{templateError}</Text> : null}
            {templateReview ? <Notice title="Replace this draft’s workouts?" body={templateReview.template.title + ' · ' + templateReview.template.duration_weeks + ' weeks · ' + templateReview.workouts.length + ' workouts. This replaces the current name, duration and all workouts, including unsaved edits. Runner, start date and support days stay the same. Nothing is saved until you save the private draft.'}
              action={<>
                <ActionButton title="Replace draft from template" disabled={busy || blocked} onPress={replaceWithTemplate} />
                <ActionButton title="Cancel template import" secondary disabled={busy} onPress={closeTemplates} />
              </>} />
              : <>
                {busy ? <Text style={styles.copy}>Loading templates…</Text> : null}
                {templateList?.length === 0 ? <Text style={styles.copy}>No reusable templates found. Create one on the website.</Text> : null}
                {templateList?.map(t => <ActionButton key={t.id} title={'Review template: ' + t.title + ' (' + t.duration_weeks + ' weeks)'} secondary disabled={busy || blocked} onPress={() => void reviewTemplate(t)} />)}
                {templateError ? <ActionButton title="Reload templates" secondary disabled={busy} onPress={() => void loadTemplates()} /> : null}
                <ActionButton title="Cancel template import" secondary disabled={busy} onPress={closeTemplates} />
              </>}
          </>}
        </View>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>Week {week} of {visibleWeeks}</Text>
        {workouts.some(w => w.week_number > weeks) ? <Text accessibilityRole="alert" style={styles.copy}>Remove workouts beyond the selected duration before saving, or restore the duration.</Text> : null}
        <ActionButton title="Previous week" secondary disabled={busy || week <= 1} onPress={() => setWeek(n => n-1)} />
        <ActionButton title="Next week" secondary disabled={busy || week >= visibleWeeks} onPress={() => setWeek(n => n+1)} />
        {visibleWeeks > 1 ? <View style={styles.card}>
          <Text style={styles.label}>Jump to week</Text>
          <TextInput accessibilityLabel="Jump to week number" accessibilityHint={'Enter a week from 1 to ' + visibleWeeks}
            value={jumpTarget} onChangeText={setJumpTarget} keyboardType="number-pad" maxLength={2}
            placeholder={'1–' + visibleWeeks} placeholderTextColor={colors.muted} style={styles.input} editable={!busy} />
          {jumpTarget && (!Number.isInteger(jump) || jump < 1 || jump > visibleWeeks)
            ? <Text accessibilityRole="alert" style={styles.copy}>Enter a week from 1 to {visibleWeeks}.</Text> : null}
          <ActionButton title="Go to week" secondary disabled={busy || !canJump} onPress={jumpToWeek} />
        </View> : null}
        <View style={styles.card}>
          <Text style={styles.label}>Copy this week</Text>
          <Text style={styles.copy}>Copy workouts to another empty week in this draft. Existing workouts are never replaced.</Text>
          <TextInput accessibilityLabel="Copy to week number" value={copyTarget} onChangeText={v => {setCopyTarget(v); setCopyNotice('');}}
            keyboardType="number-pad" maxLength={2} placeholder="Week number" placeholderTextColor={colors.muted} style={styles.input} editable={!busy && !blocked} />
          {copyTarget && !canCopy ? <Text style={styles.copy}>Choose a different empty week within the plan. The source week must contain valid workouts.</Text> : null}
          <ActionButton title="Copy to empty week" secondary disabled={busy || blocked || !canCopy} onPress={copyWeek} />
          {copyNotice ? <Text accessibilityRole="alert" style={styles.copy}>{copyNotice}</Text> : null}
        </View>
        {workoutDays.map((day, index) => <View key={day} style={styles.card}>
          <Text accessibilityRole="header" style={styles.label}>{day}</Text>
          {(['AM','PM'] as const).map(time => {
            const workout = workouts.find(w => w.week_number === week && w.day_of_week === index && w.time_of_day === time);
            const label = day + ' ' + time;
            return <View key={time} style={styles.stack}>
              {workout ? <>
                <Text style={styles.label}>{time}</Text>
                <TextInput accessibilityLabel={label + ' workout title'} value={workout.title} onChangeText={v => update(index,time,'title',v)}
                  placeholder="Workout title" placeholderTextColor={colors.muted} maxLength={120} style={styles.input} editable={!busy} />
                <TextInput accessibilityLabel={label + ' workout instructions'} value={workout.details} onChangeText={v => update(index,time,'details',v)}
                  placeholder="Instructions" placeholderTextColor={colors.muted} multiline maxLength={2000} style={[styles.input,styles.multiline]} editable={!busy} />
                <ActionButton title={'Remove ' + label} secondary disabled={busy} onPress={() => remove(index,time)} />
              </> : <ActionButton title={'Add ' + label} secondary disabled={busy || week > weeks || !Number.isInteger(weeks)} onPress={() => add(index,time)} />}
            </View>;
          })}
        </View>)}
        {saveError ? <Text accessibilityRole="alert" style={styles.copy}>{saveError}</Text> : null}
        <ActionButton title="Save private draft" busy={busy && !templatesOpen} disabled={blocked || templatesOpen || !dirty} onPress={() => void save()} />
        {blocked ? <ActionButton title="Reload latest saved draft" secondary onPress={() => dirty ? setDiscard('reload') : setRetry(n => n+1)} /> : null}
        {discard === 'reload' ? <Notice title="Discard unsaved edits?" body="Reloading replaces this local copy with the latest saved draft." action={<>
          <ActionButton title="Keep editing" secondary onPress={() => setDiscard(undefined)} />
          <ActionButton title="Discard changes and reload" onPress={() => { setDiscard(undefined); setRetry(n => n+1); }} />
        </>} /> : null}
      </>}
    <ActionButton title="Open draft on website" secondary disabled={busy} onPress={web} />
    {webError ? <Text accessibilityRole="alert" style={styles.copy}>Could not open the website. Try again.</Text> : null}
  </AppScreen>;
}

const styles = StyleSheet.create({
  heading: {color: colors.ink, fontSize: 24, fontWeight: '800'},
  label: {color: colors.ink, fontSize: 16, fontWeight: '700'},
  copy: {color: colors.muted, fontSize: 15, lineHeight: 22},
  input: {color: colors.ink, borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: spacing.sm, minHeight: 48, fontSize: 16},
  multiline: {minHeight: 96, textAlignVertical: 'top'},
  stack: {gap: spacing.sm},
  card: {gap: spacing.md, padding: spacing.md, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface},
});
