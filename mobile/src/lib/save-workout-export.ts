import type { WorkoutExport } from './workout-export';

export async function saveWorkoutExport({ filename, text }: WorkoutExport) {
  const link = document.createElement('a');
  link.href = `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
  link.download = filename;
  link.click();
}
