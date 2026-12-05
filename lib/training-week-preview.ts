import { createHash } from "node:crypto";

type WeekRow = { day_of_week: number; time_of_day: string; title: string; details: string };
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function buildTrainingWeekPreview(title: string, week: number, rows: WeekRow[]) {
  const workouts = [...rows].sort((a, b) => a.day_of_week - b.day_of_week || a.time_of_day.localeCompare(b.time_of_day))
    .map(row => ({ day: days[row.day_of_week], period: row.time_of_day, title: row.title, details: row.details }));
  const fingerprint = createHash("sha256").update(JSON.stringify([title, week, workouts])).digest("hex");
  return { workouts, fingerprint };
}
