import type { ApprovedWeek } from './training';

export const workoutDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function workoutWeekExport(planTitle: string, week: ApprovedWeek) {
  if (!week.workouts.length) return null;
  const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();
  const slug = planTitle.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, '');

  // Only the shared prescription, never check-ins, coach replies, or account data.
  const text = [
    `${oneLine(planTitle)} · Week ${week.number}`,
    ...week.workouts.map(({ day_of_week, time_of_day, title, details }) =>
      [`${workoutDays[day_of_week]} ${time_of_day}: ${oneLine(title)}`, details.trim()].filter(Boolean).join('\n')),
  ].join('\n\n') + '\n';

  return { filename: `reppd-${slug || 'plan'}-week-${week.number}.txt`, text };
}

export type WorkoutExport = NonNullable<ReturnType<typeof workoutWeekExport>>;
