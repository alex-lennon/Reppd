import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Notice } from '@/components/common';
import { getCoachWeek, type CoachPlan, type CoachWeek } from '@/lib/coach-training';
import { colors, spacing } from '@/theme';
import { workoutDays } from '@/lib/workout-export';

export function CoachWeekView({ coachId, plan, onBack, openEditor }: {
  coachId: string; plan: CoachPlan; onBack: () => void; openEditor: () => void;
}) {
  const [week, setWeek] = useState(1);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ week: number; revision: number; data?: CoachWeek; error?: string }>();
  useEffect(() => {
    let active = true;
    setState(undefined);
    void getCoachWeek(coachId, plan.id, week).then(data => {
      if (active) setState({ week, revision: retry, data });
    }).catch(error => {
      if (active) setState({ week, revision: retry, error: error instanceof Error ? error.message : 'Could not load this week.' });
    });
    return () => { active = false; };
  }, [coachId, plan.id, week, retry]);
  const current = state?.week === week && state.revision === retry ? state : undefined;
  const data = current?.data;
  const duration = data?.plan.duration_weeks ?? plan.duration_weeks;
  return <View style={styles.stack}>
    <ActionButton title="Back from saved workouts" secondary onPress={onBack} />
    <Text accessibilityRole="header" style={styles.heading}>Saved workouts</Text>
    <Text style={styles.title}>{data?.plan.title ?? plan.title}</Text>
    <Text style={styles.copy}>Read-only view of your saved schedule. Editing and sharing a week still happens on the REPPD website.</Text>
    <View style={styles.navigation}>
      <ActionButton title="Previous week" secondary disabled={week <= 1} onPress={() => setWeek(n => Math.max(1,n-1))} />
      <Text accessibilityLiveRegion="polite" style={styles.copy}>Week {week} of {duration}</Text>
      <ActionButton title="Next week" secondary disabled={week >= duration || week >= 52} onPress={() => setWeek(n => Math.min(52,duration,n+1))} />
    </View>
    {!current ? <ActivityIndicator accessibilityLabel="Loading saved workouts" color={colors.ink} /> : !data ? (
      <Notice title="Saved week unavailable" body={current.error || 'Check your connection and try again.'} action={<ActionButton title="Retry saved week" secondary onPress={() => setRetry(n => n+1)} />} />
    ) : <>
      <Text accessibilityLiveRegion="polite" style={styles.title}>{data.plan.status === 'template' ? 'Template · not shared' : data.plan.status === 'draft' ? 'Draft · not shared' : data.shared ? 'Shared with runner' : 'Not shared yet'}</Text>
      {data.workouts.length ? data.workouts.map(workout => <View key={workout.id} style={styles.card}>
        <Text style={styles.copy}>{workoutDays[workout.day_of_week]} · {workout.time_of_day}</Text>
        <Text style={styles.title}>{workout.title}</Text>
        {!!workout.details && <Text style={styles.copy}>{workout.details}</Text>}
      </View>) : <Text style={styles.copy}>No saved workouts in this week.</Text>}
      <ActionButton title="Refresh saved week" secondary onPress={() => setRetry(n => n+1)} />
    </>}
    <ActionButton title="Edit or share on website" onPress={openEditor} />
  </View>;
}
const styles = StyleSheet.create({
  heading: {color:colors.ink,fontSize:24,lineHeight:29,fontWeight:'800'},
  title: {color:colors.ink,fontSize:19,lineHeight:24,fontWeight:'800'},
  copy: {color:colors.muted,fontSize:15,lineHeight:22},
  stack: {gap:spacing.md},
  navigation: {gap:spacing.sm},
  card: {gap:spacing.sm,padding:spacing.md,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,borderRadius:14},
});
